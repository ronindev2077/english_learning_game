# English Learning Game（英文互動學習遊戲）

護眼深色模式的英文拼字、句子重組、填空與聽寫（句子／單字）互動學習專案，內建 Web Speech API 語音朗讀、多單元題庫切換、題庫產生器與鍵盤操作支援。

## 專案結構

- `index.html`：主頁面結構與題庫管理／產生器視窗
- `styles.css`：護眼深色模式樣式（無外部 CDN 依賴，可完全離線運行）
- `app.js`：遊戲邏輯、單元切換、TTS 語音控制、題庫產生器與鍵盤快捷鍵處理
- `data/units.json`：單元目錄索引（管理各課別名稱與對應題庫檔）
- `data/unit-1.json`、`data/unit-2.json`：各單元獨立題庫（支援 `spelling`、`sentence`、`fill`、`dictation`、`dictation_word` 五種題型）
- `server.py`：本地 HTTP 伺服器與 `/api/units` 讀寫 API（Python 標準函式庫，無需額外安裝套件）
- `docs/ai-question-prompt.md`：拍攝課本或網頁內容快速轉成題庫 JSON 的 AI Prompt 與匯入指南

## 啟動方式

```bash
cd c:\py_dev\english_learning_game
python server.py
```

啟動後會自動開啟 `http://127.0.0.1:8080/index.html`（若僅需開啟伺服器不自動開瀏覽器，可加 `--no-browser`）。

## 功能特色

1. **五種互動題型**：拼字練習、句子重組、句子填空、句子聽寫、單字聽寫（支援逐字母提示）。
2. **多單元／課別切換與題庫產生器**：各單元獨立 `.json` 檔案，可透過 UI 下拉選單切換，並於「⚙️ 題庫管理 / 新增」視窗中直接新增單元、單題產生、批次匯入或匯入／匯出 JSON 寫入磁碟。
3. **AI 圖片轉題庫**：參考 [docs/ai-question-prompt.md](docs/ai-question-prompt.md) 快速將課本照片或截圖轉成題庫 JSON 匯入。
4. **兒童友善語音**：自動避開低沉男聲並預設啟用 `👧 小朋友聲線`（支援手動切換系統語音與 `0.50x ～ 1.20x` 語速微調）。
5. **滑鼠與鍵盤雙支援**：支援點擊字卡、直接輸入字母／單字、數字鍵 `1–9` 快選、`Backspace` 退回與 `Enter` 送出。
