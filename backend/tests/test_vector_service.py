"""vector_service embedding batch + 429 retry akışı testleri.

Çalıştırma (backend/ dizininde):  python -m unittest discover -s tests -v
Gerçek Gemini/Chroma çağrısı yapılmaz; ikisi de mock'lanır.
"""
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from google.genai import errors as genai_errors

# Modül import edilirken gerçek ChromaDB klasörüne dokunmasın.
with patch("chromadb.PersistentClient"):
    from app.services import vector_service as vs

from app.services.pdf_service import Chunk


def rate_limit_error(retry_delay: str | None = None) -> genai_errors.APIError:
    details = []
    if retry_delay:
        details.append({"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": retry_delay})
    return genai_errors.APIError(
        429,
        {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "Quota exceeded.", "details": details}},
    )


def fake_response(batch: list[str]):
    # Her metin için tek boyutlu, metnin kendisinden türeyen bir vektör: sıra korunuyor mu kontrol edilebilsin.
    return SimpleNamespace(embeddings=[SimpleNamespace(values=[float(t)]) for t in batch])


class EmbedBatchRetryTests(unittest.TestCase):
    def setUp(self):
        self.client = MagicMock()
        self.calls: list[list[str]] = []
        patcher_client = patch.object(vs.genai, "Client", return_value=self.client)
        patcher_sleep = patch.object(vs.time, "sleep")
        patcher_client.start()
        self.sleep = patcher_sleep.start()
        self.addCleanup(patch.stopall)

    def set_responses(self, *outcomes):
        """outcomes: her çağrı için ya Exception ya da 'ok'. Bittikten sonra hep 'ok'."""
        queue = list(outcomes)

        def embed_content(model, contents, config):
            self.calls.append(list(contents))
            outcome = queue.pop(0) if queue else "ok"
            if isinstance(outcome, Exception):
                raise outcome
            return fake_response(contents)

        self.client.models.embed_content.side_effect = embed_content

    def sleeps(self) -> list[float]:
        return [c.args[0] for c in self.sleep.call_args_list]

    def test_splits_into_batches_of_20_with_delay_between(self):
        self.set_responses()
        texts = [str(i) for i in range(45)]

        vectors = vs._embed(texts, "key", "RETRIEVAL_DOCUMENT")

        self.assertEqual([len(c) for c in self.calls], [20, 20, 5])
        self.assertEqual(vectors, [[float(i)] for i in range(45)])  # sıra korunur
        self.assertEqual(self.sleeps(), [1.5, 1.5])  # yalnızca batch'ler arasında

    def test_retries_429_with_exponential_backoff_then_succeeds(self):
        self.set_responses(rate_limit_error(), rate_limit_error(), "ok")

        vectors = vs._embed(["1", "2"], "key", "RETRIEVAL_DOCUMENT")

        self.assertEqual(vectors, [[1.0], [2.0]])
        self.assertEqual(len(self.calls), 3)
        self.assertEqual(self.sleeps(), [5.0, 12.0])

    def test_uses_retry_delay_from_api_when_present(self):
        self.set_responses(rate_limit_error(retry_delay="7s"), "ok")

        vs._embed(["1"], "key", "RETRIEVAL_DOCUMENT")

        self.assertEqual(self.sleeps(), [8.0])  # API'nin 7 sn'si + 1 sn pay

    def test_uses_retry_delay_from_message_text(self):
        err = genai_errors.APIError(
            429, {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "Please retry in 3.5s."}}
        )
        self.set_responses(err, "ok")

        vs._embed(["1"], "key", "RETRIEVAL_DOCUMENT")

        self.assertEqual(self.sleeps(), [4.5])

    def test_gives_up_after_4_retries_and_keeps_429(self):
        self.set_responses(*[rate_limit_error() for _ in range(5)])

        with self.assertRaises(genai_errors.APIError) as ctx:
            vs._embed(["1"], "key", "RETRIEVAL_DOCUMENT")

        self.assertEqual(ctx.exception.code, 429)
        self.assertEqual(len(self.calls), 5)  # 1 deneme + 4 tekrar
        self.assertEqual(self.sleeps(), [5.0, 12.0, 25.0, 45.0])

    def test_does_not_wait_when_api_asks_for_too_long(self):
        self.set_responses(rate_limit_error(retry_delay="3600s"))

        with self.assertRaises(genai_errors.APIError):
            vs._embed(["1"], "key", "RETRIEVAL_DOCUMENT")

        self.assertEqual(len(self.calls), 1)
        self.assertEqual(self.sleeps(), [])

    def test_non_rate_limit_errors_are_not_retried(self):
        self.set_responses(genai_errors.APIError(400, {"error": {"code": 400, "message": "API key not valid."}}))

        with self.assertRaises(genai_errors.APIError):
            vs._embed(["1"], "key", "RETRIEVAL_DOCUMENT")

        self.assertEqual(len(self.calls), 1)
        self.assertEqual(self.sleeps(), [])

    def test_add_chunks_keeps_old_records_when_embedding_fails(self):
        self.set_responses(*[rate_limit_error() for _ in range(5)])
        chunks = [Chunk(filename="kilavuz.pdf", page=1, chunk_index=0, text="1")]

        with patch.object(vs, "_collection") as collection, patch.object(vs, "delete_document") as delete:
            with self.assertRaises(genai_errors.APIError):
                vs.add_chunks(chunks, "key")
            delete.assert_not_called()
            collection.add.assert_not_called()

    def test_add_chunks_replaces_only_after_all_batches_embedded(self):
        self.set_responses(rate_limit_error(), "ok")
        chunks = [Chunk(filename="kilavuz.pdf", page=1, chunk_index=i, text=str(i)) for i in range(25)]
        order: list[str] = []

        with patch.object(vs, "_collection") as collection, patch.object(vs, "delete_document") as delete:
            delete.side_effect = lambda name: order.append(f"delete:{len(self.calls)}")
            collection.add.side_effect = lambda **kw: order.append("add")
            added = vs.add_chunks(chunks, "key")

        self.assertEqual(added, 25)
        # 1 başarısız + 2 başarılı batch çağrısı bittikten sonra silme, ardından ekleme.
        self.assertEqual(order, ["delete:3", "add"])
        self.assertEqual(len(collection.add.call_args.kwargs["embeddings"]), 25)


if __name__ == "__main__":
    unittest.main()
