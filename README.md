# Steam 降價雷達

目前 Steam 降價遊戲的靜態網站：

- **推薦區**：折扣最深、處於新史低／平史低、評分 80% 以上的遊戲
- **排行**：折扣率排行、Deal Rate 排行、遊戲評分排行
- **全部折扣中**：搜尋、史低狀態篩選（新史低／平史低／高於史低）、多種排序
- 每款遊戲附遊戲圖、台幣售價、史低價、評分與 Steam 商店連結

## 資料來源

- [CheapShark API](https://apidocs.cheapshark.com/)：Steam 商店折扣、折扣率、
  Steam 評分、Deal Rate（0–10）、歷來最低價（美元）
- Steam 商店 API（`cc=tw`）：台灣區台幣售價

史低判斷以美元現價與 CheapShark 追蹤到的歷來最低價比較：
低於它為「新史低」、等於它為「平史低」、高於它顯示距史低百分比。
實際售價與折扣以 Steam 商店頁面為準。

## 本機執行

```bash
python3 scripts/update_data.py   # 更新 data/deals.json
python3 -m http.server 8000      # 開 http://localhost:8000
```

## 部署（GitHub Pages）

1. 將此 repo 推上 GitHub。
2. Settings → Pages → Source 選 `main` 分支根目錄。
3. `.github/workflows/update-data.yml` 會每 6 小時自動更新資料並提交，
   Pages 隨之重新部署。
