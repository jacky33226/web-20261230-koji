# 麴日食堂 · KOJI SHOKUDO

[開啟菜單](https://jacky33226.github.io/web-20261230-koji/)　[03 桌](https://jacky33226.github.io/web-20261230-koji/?table=03)　[廚房看板](https://jacky33226.github.io/web-20261230-koji/#kitchen)

## 如何體驗

1. 從桌號管理列印 01 至 12 桌的 QR Code。用手機掃碼會開啟該桌的菜單。在同一瀏覽器另開分頁作為廚房。
2. 點選料理，選擇份量、配料、冰量及備註。可加點、修改份數和移除。每筆訂單按餐點小計加收 10% 服務費，四捨五入至整元。
3. 送出後可在接單前取消。在廚房按開始製作、製作完成、確認上餐。供應管理可設定售完並擋下購物車中的同款料理。
4. 所有未結帳訂單上餐後，回到我的訂單結清本桌，再從歷史訂單列印明細。

這是虛構的單機教學示範。IndexedDB 保存每桌購物車、供應狀態、歷史訂單。相同來源和瀏覽器設定檔的分頁會同步。跨裝置僅傳遞桌號網址，資料分開。無廚房權限、真實訂單、外部服務或付款，請勿輸入個資。清除網站資料會清空紀錄。

## 選題

2026-12-30 查閱 Upwork 的[電商](https://www.upwork.com/freelance-jobs/e-commerce/) 3,333 件、[CRM](https://www.upwork.com/freelance-jobs/crm/) 1,290 件和[庫存管理](https://www.upwork.com/freelance-jobs/inventory-management/) 188 件分類樣本。類別會重疊，也有非網站工作，這些數字無法代表全球需求排名或每日新案數。本日依指定清單加做此題。

12 月 1 日的[行動選單與桌碼管理案](https://www.upwork.com/freelance-jobs/apply/Restaurant-Menu-Website-Mobile-Friendly-Code-and-Easy-Admin-Panel_~022127849310260167872/)及 12 月 28 日的[餐廳後台案](https://www.upwork.com/freelance-jobs/apply/Frontend-Developer-Needed-Restaurant-Admin-Dashboard_~022137530791316027326/)都需要店家可維護的菜單。本作將供應狀態與點餐、出餐、結帳串接。

## 開發與測試

靜態網站直接由主目錄部署。以 Node.js 22+、Chrome 及 Python 3 驗證。在專案目錄執行下列指令，另開終端機跑測試。

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

```sh
npm install --no-save --ignore-scripts --package-lock=false playwright-core@1.66.1 axe-core@4.14.1 jsqr@1.4.0
node tests/flow.cjs http://127.0.0.1:8080/
node tests/flow.cjs https://jacky33226.github.io/web-20261230-koji/
```

[流程測試](tests/flow.cjs) 使用新的 Chrome 環境，檢查繁中、英文、日文，320、390、768、1024、1440 像素版面，抽測 axe、重整與跨分頁。尚未驗證 Safari、實體觸控設備和螢幕閱讀器。圖示來自 [Lucide 0.468.0](assets/LUCIDE-LICENSE.txt)。 另以 jsQR 解碼 12 張桌碼，測試同桌加點、廚房接單與取消衝突、結帳期間加單、售完、付款及收據。尚未實測印出的桌卡或手機掃碼。

[餐點圖及生成說明](image-prompts.md) · [QR Code Generator 1.4.4](assets/QRCODE-LICENSE.txt)
## 12 月 30 日複驗

在寫入排隊時返回其他桌，購物車、送單及付款仍以按下按鈕當下的桌號為準，不會把使用者拉回舊頁面。測試另涵蓋搜尋返回、手機與桌機重複鍵盤加減、上下限、三語供應管理按鈕名稱，以及儲存初始化失敗的手動重試。
