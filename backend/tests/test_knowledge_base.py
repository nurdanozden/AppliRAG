"""knowledge_base.seed_knowledge_base testleri. Gemini, Chroma ve PDF ayrıştırma mock'lanır."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from google.genai import errors as genai_errors

with patch("chromadb.PersistentClient"):
    from app.services import knowledge_base as kb
    from app.services import vector_service

from app.services.pdf_service import Chunk


def rate_limit_error() -> genai_errors.APIError:
    return genai_errors.APIError(429, {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "Quota"}})


class SeedTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = Path(self.tmp.name)
        for name in ("a.pdf", "b.PDF", "c.pdf", "notlar.txt"):
            (self.dir / name).write_bytes(b"%PDF-1.4")

        self.indexed: set[str] = {"b.PDF"}
        self.added: list[str] = []
        self.add_outcomes: dict[str, list] = {}

        def add_chunks(chunks, api_key):
            name = chunks[0].filename
            queue = self.add_outcomes.get(name, [])
            if queue:
                outcome = queue.pop(0)
                if isinstance(outcome, Exception):
                    raise outcome
            self.added.append(name)
            self.indexed.add(name)
            return len(chunks)

        patches = [
            patch.object(vector_service, "document_exists", side_effect=lambda n: n in self.indexed),
            patch.object(vector_service, "add_chunks", side_effect=add_chunks),
            patch.object(kb.pdf_service, "extract_chunks",
                         side_effect=lambda data, name: ([Chunk("metin", name, 1, 0)], 1)),
            patch.object(kb, "resolve_api_key", return_value="env-key"),
        ]
        for p in patches:
            p.start()
        self.sleep = patch.object(kb.time, "sleep").start()
        self.addCleanup(patch.stopall)

    def test_indexes_only_missing_pdfs(self):
        status = kb.seed_knowledge_base(self.dir)

        self.assertEqual(self.added, ["a.pdf", "c.pdf"])  # b zaten var, .txt yok sayılır
        self.assertEqual(status["state"], "ready")
        self.assertEqual(status["total"], 3)
        self.assertEqual(status["pending"], [])

    def test_second_run_is_noop(self):
        kb.seed_knowledge_base(self.dir)
        self.added.clear()

        status = kb.seed_knowledge_base(self.dir)

        self.assertEqual(self.added, [])
        self.assertEqual(status["state"], "ready")

    def test_rate_limited_document_retried_after_cooldown(self):
        self.add_outcomes["a.pdf"] = [rate_limit_error()]

        status = kb.seed_knowledge_base(self.dir)

        self.assertEqual(self.added, ["c.pdf", "a.pdf"])
        self.sleep.assert_called_once_with(kb.ROUND_COOLDOWN_SECONDS)
        self.assertEqual(status["state"], "ready")
        self.assertEqual(status["errors"], {})

    def test_broken_pdf_does_not_stop_others(self):
        self.add_outcomes["a.pdf"] = [ValueError("bozuk")]

        status = kb.seed_knowledge_base(self.dir)

        self.assertEqual(self.added, ["c.pdf"])
        self.assertEqual(status["state"], "error")
        self.assertEqual(status["pending"], ["a.pdf"])
        self.assertIn("a.pdf", status["errors"])
        self.sleep.assert_not_called()  # kota dışı hata tekrar denenmez

    def test_missing_api_key(self):
        with patch.object(kb, "resolve_api_key", side_effect=ValueError("yok")):
            status = kb.seed_knowledge_base(self.dir)

        self.assertEqual(self.added, [])
        self.assertEqual(status["state"], "error")
        self.assertEqual(set(status["errors"]), {"a.pdf", "c.pdf"})


if __name__ == "__main__":
    unittest.main()
