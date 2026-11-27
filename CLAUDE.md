# FPV 動作教練

規格：`docs/spec.md`（唯一依據）。目前階段：Phase 1–2 程式完成，**待 Pocket 實機驗收**（見 README「驗收狀態」）。

## 現況
- 輸入：`GamepadInputSource`、校正精靈（`input/wizard*.ts`）、profile 保存、更新頻率、`ArmGate` 都已完成；上層只依賴 `InputSource` 介面。
- 模擬：`physics/step.ts` 固定 2 ms 步長；`sim/flight-sim.ts` 以模擬時間查 `InputTimeline`，與畫面更新率無關。
- 畫面：`render/scene-view.ts` 兩個 renderer 共用同一場景，所有面板讀同一筆 `FlightSample`。
- `DummyInputSource`、`ScriptedInputSource` 是假資料（`?input=dummy`、`?input=dummy-flight`），只供版面檢查。
- 下一步：Pocket 實測 Phase 1 → 依結果調門檻；再進 Phase 3（軌跡、ghost、時間軸、replay、Actual rates）。
- 通道對應依 `tools/usb-test.html` 的實測報告驗證，不可猜測通道順序。

## 程式規則
- 先讀現有檔案再寫；有疑慮先停下詢問。優先修改，不整檔重寫。
- 檔案上限：動態程式 200 行、靜態 250 行。
- Composition over inheritance；explicit over implicit。
- 測行為，不測實作。完成前執行 `npm test` 與 `npm run build`。
- 取捨順序：可測試性 → 可讀性 → 簡單 → 可還原。
- 不可靜默吞掉例外。
- 不複製 GPL、非商用或無授權專案的程式碼。
