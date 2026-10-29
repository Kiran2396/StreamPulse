import re
import html
from typing import List

# Common English stop words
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

def clean_text(raw_text: str) -> str:
    """
    Cleans raw text by decoding HTML entities, stripping HTML tags,
    removing URLs, and normalizing whitespace.
    """
    if not raw_text or not isinstance(raw_text, str):
        return ""
    # Decode HTML entities (e.g. &amp;, &#x27;)
    decoded = html.unescape(raw_text)
    # Remove HTML tags (e.g. <p>, <a href=...>)
    stripped_tags = re.sub(r'<[^>]+>', ' ', decoded)
    # Remove URLs
    stripped_urls = re.sub(r'https?://\S+|www\.\S+', ' ', stripped_tags)
    # Normalize whitespace
    normalized = re.sub(r'\s+', ' ', stripped_urls).strip()
    return normalized

def extract_keywords(cleaned_text: str, max_keywords: int = 5) -> List[str]:
    """
    Extracts top deterministic keyword candidates based on frequency of
    non-stopwords with length >= 3.
    """
    if not cleaned_text:
        return []
    # Tokenize words containing only alphabetical characters of length >= 3
    tokens = re.findall(r'\b[a-zA-Z]{3,}\b', cleaned_text.lower())
    
    # Filter stopwords
    filtered = [t for t in tokens if t not in STOP_WORDS]
    if not filtered:
        return []

    # Count frequencies
    freq = {}
    for t in filtered:
        freq[t] = freq.get(t, 0) + 1

    # Sort by frequency descending, then alphabetical
    sorted_keywords = sorted(freq.keys(), key=lambda k: (-freq[k], k))
    return sorted_keywords[:max_keywords]
