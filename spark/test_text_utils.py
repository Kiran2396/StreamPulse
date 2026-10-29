import sys
from text_utils import clean_text, extract_keywords

def test_clean_text():
    raw = "Here is a &quot;story&quot; &amp; discussion <p>Check <a href='https://example.com'>link</a></p> for details."
    cleaned = clean_text(raw)
    assert "Here is a \"story\" & discussion Check link for details." == cleaned, f"Unexpected cleaned: {cleaned}"
    print("test_clean_text: PASSED")

def test_extract_keywords():
    text = "Machine learning algorithms and deep learning models for predictive learning systems."
    keywords = extract_keywords(text, max_keywords=4)
    assert "learning" in keywords, f"Expected 'learning' in keywords: {keywords}"
    assert "algorithms" in keywords or "models" in keywords
    print(f"test_extract_keywords: PASSED -> {keywords}")

def test_empty_and_malformed():
    assert clean_text("") == ""
    assert clean_text(None) == ""
    assert extract_keywords("") == []
    assert extract_keywords(None) == []
    print("test_empty_and_malformed: PASSED")

if __name__ == "__main__":
    test_clean_text()
    test_extract_keywords()
    test_empty_and_malformed()
    print("All text utility tests passed successfully!")
