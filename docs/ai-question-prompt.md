# 圖片轉題庫 JSON：AI Prompt 與匯入指南

拍攝課本單字表、例句或截取網頁學習內容後，可將圖片連同下方 Prompt 貼給支援視覺輸入的 AI（如 Gemini），即可快速產生本遊戲可直接匯入的題庫 JSON。

---

## 一、複製用 Prompt

```text
請幫我把圖片中的英文學習內容（單字、片語或例句）轉換成「英文互動學習遊戲」專用的 JSON 陣列格式。

【輸出規範】
1. 僅輸出純 JSON 陣列 `[...]`（不要有額外說明文字或註解），`id` 從 1 開始依序遞增。
2. 根據圖片內容自動分配或產生以下 5 種題型（可依內容挑選最適合的題型，單字建議搭配 spelling 或 dictation_word，句子建議搭配 sentence、fill 或 dictation）：

- 題型 1：拼字練習 (spelling)
{
  "id": 1,
  "type": "spelling",
  "badge": "拼字練習",
  "subHint": "詞性 · /音標/（若圖片無音標可自行補充 KK 或 IPA）",
  "cn": "繁體中文意思",
  "answerText": "EXPLORE",
  "tokens": ["E", "X", "P", "L", "O", "R", "E"],
  "scrambled": ["L", "E", "R", "O", "X", "E", "P"],
  "kbHint": "⌨️ 鍵盤：直接輸入 A–Z 填入 · Backspace 退回 · Enter 檢查/下一題"
}
※ 注意：answerText、tokens、scrambled 必須全部大寫，且 scrambled 必須打亂順序不可與 tokens 相同。

- 題型 2：句子重組 (sentence)
{
  "id": 2,
  "type": "sentence",
  "badge": "句子重組",
  "subHint": "點擊字卡或用鍵盤選取單字",
  "cn": "繁體中文翻譯",
  "answerText": "Small steps every day lead to big changes.",
  "tokens": ["Small", "steps", "every", "day", "lead", "to", "big", "changes."],
  "scrambled": ["day", "big", "Small", "lead", "changes.", "every", "to", "steps"],
  "kbHint": "⌨️ 鍵盤：按數字 1–8 或打字配對單字 · Backspace 退回 · Enter 檢查"
}
※ 注意：tokens 依空白斷詞（標點符號附著於該字後方），scrambled 必須打亂順序。

- 題型 3：句子填空 (fill)
{
  "id": 3,
  "type": "fill",
  "badge": "句子填空",
  "subHint": "直接輸入單字或點擊下方字卡填入空格",
  "cn": "繁體中文翻譯",
  "answerText": "How old are you?",
  "prefix": "How",
  "suffix": "are you?",
  "blankAnswer": "old",
  "options": ["old", "tall", "many", "much"],
  "kbHint": "⌨️ 鍵盤：直接輸入英文單字或按 1–4 選字卡 · Enter 檢查/下一題"
}
※ 注意：options 固定 4 個選項，必須包含 blankAnswer 並隨機排列，其餘 3 個為合理干擾字。

- 題型 4：句子聽寫 (dictation)
{
  "id": 4,
  "type": "dictation",
  "badge": "句子聽寫",
  "subHint": "點擊「播放題目」聆聽句子並用鍵盤輸入",
  "cn": "🎧 聽音輸入完整英文（提示：繁體中文翻譯）",
  "answerText": "How old are you?",
  "kbHint": "⌨️ 鍵盤：輸入完整英文句子（大小寫與標點皆可）· Enter 檢查"
}

- 題型 5：單字聽寫 (dictation_word)
{
  "id": 5,
  "type": "dictation_word",
  "badge": "單字聽寫",
  "subHint": "點擊「播放題目」聆聽單字並用鍵盤拼出",
  "cn": "🎧 聽音拼出英文單字（提示：繁體中文意思）",
  "answerText": "morning",
  "kbHint": "⌨️ 鍵盤：聽音輸入英文單字（大小寫皆可）· Enter 檢查"
}

請開始解析圖片並輸出完整的 JSON 陣列。
```

---

## 二、匯入方式與注意事項

1. **存成 `.json` 檔案**：將 AI 產出的純 JSON 陣列儲存為 `.json` 檔（例如 `lesson-3.json`）。
2. **透過介面匯入並寫入題庫**：
   - 開啟遊戲後，點擊右上角 **「⚙️ 題庫管理 / 新增」**。
   - 點擊 **「＋ 新增單元」** 建立新課別（例如 `單元三：第三課`）。
   - 點擊 **「⬆️ 匯入 JSON 覆蓋本單元」** 並選擇剛存好的 `.json` 檔，系統會自動寫入 `data/` 目錄下對應單元的 `.json` 檔。
3. **注意事項**：
   - 請確保已透過 `python server.py` 啟動本地伺服器，介面寫入與建立單元 API 才能正常運作。
   - 單一單元建議控制在合理題數，若為多課別內容請分別建立不同單元以維持切換流暢。
   - 若僅需快速輸入少量單字或句子，也可直接使用題庫管理視窗中的 **「單題產生器」** 或 **「批次快速匯入」**。
