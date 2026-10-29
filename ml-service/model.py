import re
import html
from datetime import datetime, timezone
from typing import Dict, Any, List
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

MODEL_NAME = "vader-sentiment-classifier"
MODEL_VERSION = "1.0.0"

# Stopwords for keyword extraction
STOP_WORDS = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and",
    "any", "are", "aren't", "as", "at", "be", "because", "been", "before", "being",
    "below", "between", "both", "but", "by", "can't", "cannot", "could", "couldn't",
    "did", "didn't", "do", "does", "doesn't", "doing", "don't", "down", "during",
    "each", "few", "for", "from", "further", "had", "hadn't", "has", "hasn't",
    "have", "haven't", "having", "he", "he'd", "he'll", "he's", "her", "here",
    "here's", "hers", "herself", "him", "himself", "his", "how", "how's", "i",
    "i'd", "i'll", "i'm", "i've", "if", "in", "into", "is", "isn't", "it",
    "it's", "its", "itself", "let's", "me", "more", "most", "mustn't", "my",
    "myself", "no", "nor", "not", "of", "off", "on", "once", "only", "or",
    "other", "ought", "our", "ours", "ourselves", "out", "over", "own", "same",
    "shan't", "she", "she'd", "she'll", "she's", "should", "shouldn't", "so",
    "some", "such", "than", "that", "that's", "the", "their", "theirs", "them",
    "themselves", "then", "there", "there's", "these", "they", "they'd", "they'll",
    "they're", "they've", "this", "those", "through", "to", "too", "under",
    "until", "up", "very", "was", "wasn't", "we", "we'd", "we'll", "we're",
    "we've", "were", "weren't", "what", "what's", "when", "when's", "where",
    "where's", "which", "while", "who", "who's", "whom", "why", "why's", "with",
    "won't", "would", "wouldn't", "you", "you'd", "you'll", "you're", "you've",
    "your", "yours", "yourself", "yourselves"
}

# Documented topic domain taxonomy
TOPIC_KEYWORDS = {
    "technology": {
        "ai", "software", "hardware", "cloud", "api", "linux", "algorithm",
        "model", "database", "server", "system", "data", "security", "cyber",
        "network", "infra", "streaming", "kafka", "spark", "computer", "intel",
        "nvidia", "amd", "apple", "google", "microsoft", "amazon", "meta"
    },
    "programming": {
        "python", "javascript", "typescript", "rust", "golang", "compiler",
        "bug", "function", "git", "github", "dev", "code", "framework",
        "library", "developer", "coding", "syntax", "refactor", "frontend",
        "backend", "react", "node", "express", "sql", "html", "css"
    },
    "business": {
        "startup", "market", "funding", "vc", "revenue", "company", "hiring",
        "investor", "economy", "money", "stock", "valuation", "sales",
        "business", "fintech", "growth", "ipo", "profit", "layoff", "enterprise"
    },
    "science": {
        "physics", "biology", "chemistry", "nasa", "space", "artemis",
        "quantum", "research", "paper", "health", "medical", "climate",
        "astronomy", "scientific", "experiment", "gravity", "energy", "fusion"
    }
}

class SentimentInferenceEngine:
    def __init__(self):
        self.analyzer = SentimentIntensityAnalyzer()

    def clean_text(self, text: str) -> str:
        """
        Cleans HTML entities and tags while preserving punctuation,
        capitalization, and emojis critical for sentiment analysis.
        """
        if not text or not isinstance(text, str):
            return ""
        # Decode HTML entities (&quot;, &#x27;, &amp;)
        decoded = html.unescape(text)
        # Strip HTML tags (<p>, <a>, etc.)
        stripped = re.sub(r'<[^>]+>', ' ', decoded)
        # Strip URLs
        stripped_urls = re.sub(r'https?://\S+|www\.\S+', ' ', stripped)
        # Normalize whitespace
        normalized = re.sub(r'\s+', ' ', stripped_urls).strip()
        # Truncate to reasonable max length to protect CPU
        return normalized[:5000]

    def extract_keywords(self, cleaned: str, max_keywords: int = 5) -> List[str]:
        """Extracts top non-stopword keyword candidates by frequency."""
        if not cleaned:
            return []
        tokens = re.findall(r'\b[a-zA-Z]{3,}\b', cleaned.lower())
        filtered = [t for t in tokens if t not in STOP_WORDS]
        if not filtered:
            return []
        freq = {}
        for t in filtered:
            freq[t] = freq.get(t, 0) + 1
        sorted_tokens = sorted(freq.keys(), key=lambda k: (-freq[k], k))
        return sorted_tokens[:max_keywords]

    def predict_topic(self, cleaned: str) -> str:
        """Predicts topic from a small documented taxonomy with general fallback."""
        if not cleaned:
            return "general"
        tokens = set(re.findall(r'\b[a-zA-Z]{2,}\b', cleaned.lower()))
        best_topic = "general"
        max_matches = 0

        for topic, keywords in TOPIC_KEYWORDS.items():
            matches = len(tokens.intersection(keywords))
            if matches > max_matches:
                max_matches = matches
                best_topic = topic

        return best_topic

    def predict(self, text: str) -> Dict[str, Any]:
        """
        Runs sentiment classification, keyword extraction, and topic categorization.
        Returns a structured dictionary with bounded confidence and raw scores.
        """
        cleaned = self.clean_text(text)
        now_iso = datetime.now(timezone.utc).isoformat()

        if not cleaned:
            return {
                "sentiment": "neutral",
                "confidence": 1.0,
                "sentiment_score": 0.0,
                "topic": "general",
                "keywords": [],
                "cleaned_text": "",
                "model_name": MODEL_NAME,
                "model_version": MODEL_VERSION,
                "processed_at": now_iso,
            }

        scores = self.analyzer.polarity_scores(cleaned)
        compound = float(scores["compound"])

        # VADER threshold classification
        if compound >= 0.05:
            sentiment = "positive"
            # Bounded confidence: magnitude of positive sentiment intensity [0.05, 1.0] -> [0.05, 1.0]
            confidence = round(compound, 4)
        elif compound <= -0.05:
            sentiment = "negative"
            # Bounded confidence: absolute magnitude of negative sentiment intensity
            confidence = round(abs(compound), 4)
        else:
            sentiment = "neutral"
            # Confidence in neutrality: VADER's neutral proportion
            confidence = round(float(scores.get("neu", 1.0)), 4)

        topic = self.predict_topic(cleaned)
        keywords = self.extract_keywords(cleaned, max_keywords=5)

        return {
            "sentiment": sentiment,
            "confidence": min(1.0, max(0.0, confidence)),
            "sentiment_score": round(compound, 4),
            "topic": topic,
            "keywords": keywords,
            "cleaned_text": cleaned,
            "model_name": MODEL_NAME,
            "model_version": MODEL_VERSION,
            "processed_at": now_iso,
        }

engine = SentimentInferenceEngine()
