# FPV 動作教練

規格：`docs/spec.md`（唯一依據）。目前階段：Phase 1–4 程式完成，**待 Pocket 實機驗收與新手測試**（見 README「驗收狀態」）。

## 現況
- 輸入：`GamepadInputSource`、校正精靈、profile、更新頻率、`ArmGate`；沒有已校正遙控器時用 `KeyboardSticks`（`app/keyboard-input.ts`，同樣經過 arm gate；遙控器使用中斷線時維持暫停，按鍵才改用鍵盤）。
- 飛控：`fc/command.ts` = rates（Actual／線性、3 組 profile）＋ throttle 曲線 → 角速度目標與推力；`fc/level.ts` 為 Angle／Horizon 自穩（Phase 5 提前做）。飛控模式記在 `ControlFrame.mode`。
- 模擬：`physics/step.ts` 固定 2 ms；`sim/flight-sim.ts` 每步積分機體軸旋轉（`FlightSample.rotation`），可 `held`（空中起始）。
- `app/session.ts`：模擬＋招式狀態機＋紀錄＋嘗試記錄；`app/display.ts`：live／replay，所有面板讀同一筆 `Frame.sample`。
- 招式只是資料（`maneuvers/backflip.ts`）；`tracker.ts` 階段、`evaluate.ts` 評估、`demo.ts` 以閉迴路腳本產生示範輸入。
- 分析：`analysis/metrics.ts`、`altitude-loss.ts`、`ghosts.ts`，皆為純函式。
- 技巧分級：`maneuvers/catalog.ts`（5 級）；第一級基本功在 `drills/`（練習定義與評估皆純函式、`demo-pilot.ts` 路徑示範飛行員、`drill-run.ts` 接到 session）；進度在 `app/progress.ts`。
- `DummyInputSource`、`ScriptedInputSource` 是假資料，只供版面檢查。
- 下一步：Pocket 實測 → 依結果調門檻與示範參數；新手首堂課測試；再進 Phase 5。
- 通道對應依 `tools/usb-test.html` 的實測報告驗證，不可猜測通道順序。

## 程式規則
- 先讀現有檔案再寫；有疑慮先停下詢問。優先修改，不整檔重寫。
- 檔案上限：TypeScript 程式 300 行（2026-12-01 由 200／250 調整）；翻譯表（`src/i18n/*`）與純資料表不受限（保留 TypeScript，漏翻譯才會編譯失敗）。
- Composition over inheritance；explicit over implicit。
- 測行為，不測實作。完成前執行 `npm test` 與 `npm run build`。
- 取捨順序：可測試性 → 可讀性 → 簡單 → 可還原。
- 不可靜默吞掉例外。
- 介面文字一律用 `t('key')`：先加到 `src/i18n/zh-core.ts` 或 `zh-ui.ts`，再補 `en`／`ja`／`uk` 同一個 key（漏翻譯會編譯失敗）。FPV 慣用詞（Acro、Throttle、Yaw、FOV 等）可保留英文。狀態與旗標用英文 id，顯示時才翻譯。
- 不複製 GPL、非商用或無授權專案的程式碼。
