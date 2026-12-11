"""rag_service kaynak (sources + chunks) yapısı testleri. Gemini ve Chroma mock'lanır."""
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

with patch("chromadb.PersistentClient"):
    from app.services import rag_service, vector_service

from app.main import ChatResponse

RETRIEVED = [
    {"text": "Filtreyi ılık suyla yıkayın.", "filename": "kilavuz.pdf", "page": 6, "distance": 0.1},
    {"text": "E4: su girişi hatası.", "filename": "hata.pdf", "page": 2, "distance": 0.2},
    {"text": "Filtre kapağını saat yönünün tersine çevirin.", "filename": "kilavuz.pdf", "page": 3, "distance": 0.3},
    {"text": "Filtreyi her ay kontrol edin.", "filename": "kilavuz.pdf", "page": 6, "distance": 0.4},
]


class AnswerQuestionSourcesTests(unittest.TestCase):
    def ask(self, answer_text: str, retrieved=RETRIEVED) -> dict:
        client = MagicMock()
        client.models.generate_content.return_value = SimpleNamespace(text=answer_text)
        with patch.object(vector_service, "query", return_value=retrieved) as query, \
                patch.object(rag_service.genai, "Client", return_value=client):
            result = rag_service.answer_question("Filtre nasıl temizlenir?", "key")
        query.assert_called_once()  # ek DB sorgusu yok
        return result

    def test_sources_include_chunks_in_retrieval_order(self):
        result = self.ask("Filtreyi yıkayın.")

        self.assertEqual(
            result["sources"],
            [
                {
                    "filename": "kilavuz.pdf",
                    "pages": [3, 6],
                    "chunks": [
                        {"page": 6, "text": "Filtreyi ılık suyla yıkayın."},
                        {"page": 3, "text": "Filtre kapağını saat yönünün tersine çevirin."},
                        {"page": 6, "text": "Filtreyi her ay kontrol edin."},
                    ],
                },
                {"filename": "hata.pdf", "pages": [2], "chunks": [{"page": 2, "text": "E4: su girişi hatası."}]},
            ],
        )
        ChatResponse.model_validate(result)  # API şemasına uyuyor

    def test_refusal_returns_empty_sources(self):
        result = self.ask(rag_service.REFUSAL_MESSAGE)
        self.assertEqual(result, {"answer": rag_service.REFUSAL_MESSAGE, "sources": []})

    def test_no_retrieval_returns_empty_sources(self):
        with patch.object(vector_service, "query", return_value=[]):
            result = rag_service.answer_question("Merhaba", "key")
        self.assertEqual(result["sources"], [])

    def test_schema_still_accepts_sources_without_chunks(self):
        resp = ChatResponse.model_validate({"answer": "a", "sources": [{"filename": "x.pdf", "pages": [1]}]})
        self.assertEqual(resp.sources[0].chunks, [])


if __name__ == "__main__":
    unittest.main()
