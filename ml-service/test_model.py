from model import engine

def test_inference_sentiment():
    print("[test_model] Testing positive, negative, and neutral classifications...")

    # 1. Positive text
    pos_text = "This breakthrough in open-source AI is absolutely fantastic and incredible! Great work!"
    res_pos = engine.predict(pos_text)
    print("Positive sample result:", res_pos["sentiment"], "score:", res_pos["sentiment_score"], "topic:", res_pos["topic"])
    assert res_pos["sentiment"] == "positive", f"Expected positive, got {res_pos['sentiment']}"
    assert res_pos["confidence"] > 0.5
    assert res_pos["topic"] == "technology"

    # 2. Negative text
    neg_text = "Terrible outage today. The servers crashed and everything is broken and ruined."
    res_neg = engine.predict(neg_text)
    print("Negative sample result:", res_neg["sentiment"], "score:", res_neg["sentiment_score"], "topic:", res_neg["topic"])
    assert res_neg["sentiment"] == "negative", f"Expected negative, got {res_neg['sentiment']}"
    assert res_neg["confidence"] > 0.5

    # 3. Neutral text
    neu_text = "The committee will convene on Tuesday at 10:00 AM to review the agenda items."
    res_neu = engine.predict(neu_text)
    print("Neutral sample result:", res_neu["sentiment"], "score:", res_neu["sentiment_score"], "topic:", res_neu["topic"])
    assert res_neu["sentiment"] == "neutral", f"Expected neutral, got {res_neu['sentiment']}"

    # 4. Programming topic test
    prog_text = "Refactoring Python code and fixing TypeScript compiler bugs in our git repository."
    res_prog = engine.predict(prog_text)
    print("Programming topic result:", res_prog["topic"], "keywords:", res_prog["keywords"])
    assert res_prog["topic"] == "programming"

    # 5. Empty text handling
    empty_res = engine.predict("")
    assert empty_res["sentiment"] == "neutral"
    assert empty_res["confidence"] == 1.0
    print("Empty text result: neutral/fallback verified")

    print("[test_model] All model unit tests PASSED successfully!")

if __name__ == "__main__":
    test_inference_sentiment()
