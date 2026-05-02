<template>
  <div class="help-page">

    <div class="page-header" style="flex-wrap:wrap;gap:12px;">
      <div>
        <div class="page-title">📖 使用說明</div>
        <div class="page-subtitle">系統操作手冊・版本 1.4</div>
      </div>
      <button class="btn btn-secondary" onclick="window.print()">🖨️ 列印 / 另存 PDF</button>
    </div>

    <!-- 目錄 -->
    <div class="help-toc card" style="margin-bottom:24px;">
      <div style="font-size:13px;font-weight:700;color:var(--text-secondary);margin-bottom:10px;">目錄</div>
      <div class="toc-grid">
        <a href="#section-punch" class="toc-item">📱 員工打卡</a>
        <a href="#section-employee" class="toc-item">👥 員工管理</a>
        <a href="#section-schedule" class="toc-item">📋 排班管理</a>
        <a href="#section-split" class="toc-item">⏱ 二段班打卡</a>
        <a href="#section-timeline" class="toc-item">📊 時間軸視圖</a>
        <a href="#section-attendance" class="toc-item">📋 考勤紀錄</a>
        <a href="#section-payroll" class="toc-item">💰 薪資計算</a>
        <a href="#section-settings" class="toc-item">⚙️ 系統設定</a>
      </div>
    </div>

    <!-- ── 員工打卡 ── -->
    <section id="section-punch" class="help-section">
      <div class="section-title">📱 員工打卡</div>

      <div class="help-highlight">
        員工打卡頁是一個獨立頁面，不需要進入管理後台，員工只要用手機開啟即可打卡。
      </div>

      <div class="help-row">
        <div style="flex:1;min-width:0;">
          <div class="help-subtitle">打卡網址</div>
          <div class="code-block">{{ punchUrl }}</div>

          <div class="help-subtitle" style="margin-top:20px;">給員工的三種方式</div>
          <div class="help-step-list">
            <div class="help-step">
              <div class="step-num">1</div>
              <div>
                <strong>掃 QR Code（最推薦）</strong><br>
                <span class="step-desc">將右側 QR Code 截圖或印出，貼在工作場所明顯處。員工用手機相機掃描即可開啟打卡頁，完全不用記網址。</span>
              </div>
            </div>
            <div class="help-step">
              <div class="step-num">2</div>
              <div>
                <strong>加到手機桌面（像 APP 一樣）</strong><br>
                <span class="step-desc">
                  員工第一次用手機開啟打卡網址後：<br>
                  • iPhone：點下方分享圖示 → 「加入主畫面」<br>
                  • Android：點右上選單 → 「加到主畫面」或「安裝應用程式」<br>
                  之後直接點桌面圖示就能打卡，跟 APP 一樣方便。
                </span>
              </div>
            </div>
            <div class="help-step">
              <div class="step-num">3</div>
              <div>
                <strong>LINE 或通訊軟體傳連結</strong><br>
                <span class="step-desc">在員工群組貼上網址，員工點開後加入書籤即可。</span>
              </div>
            </div>
          </div>

          <div class="help-subtitle" style="margin-top:20px;">打卡操作步驟</div>
          <div class="help-step-list">
            <div class="help-step">
              <div class="step-num">1</div>
              <div>輸入「員工編號」（例：A0001）+ 「打卡 PIN」（6 位數字）→ 點「登入打卡」</div>
            </div>
            <div class="help-step">
              <div class="step-num">2</div>
              <div>登入後看到大圓形按鈕：<br>
                <span class="badge-green">☀️ 上班打卡</span> — 到班時按<br>
                <span class="badge-orange">🌙 下班打卡</span> — 離班時按
              </div>
            </div>
            <div class="help-step">
              <div class="step-num">3</div>
              <div>看到「✅ 今日打卡完成」表示上下班都已打卡，頁面會顯示上班時間、下班時間與總時數。</div>
            </div>
          </div>

          <div class="help-note">
            💡 打卡時間由伺服器記錄，員工的手機時鐘無法影響打卡時間，確保記錄準確。
          </div>
        </div>

        <!-- QR Code -->
        <div class="qr-box">
          <div class="qr-label">打卡頁 QR Code</div>
          <img v-if="qrDataUrl" :src="qrDataUrl" width="180" height="180" alt="打卡頁QR Code" />
          <div v-else class="qr-loading">產生中...</div>
          <div class="qr-url">{{ punchUrl }}</div>
          <div style="font-size:11px;color:var(--text-muted);margin-top:6px;text-align:center;">
            截圖或印出貼在工作場所
          </div>
        </div>
      </div>
    </section>

    <!-- ── 員工管理 ── -->
    <section id="section-employee" class="help-section">
      <div class="section-title">👥 員工管理</div>
      <div class="help-highlight">
        每位員工在系統中有一個員工編號（打卡帳號），建立員工時同時設定打卡 PIN，主管需親口告知員工其 PIN。
      </div>

      <div class="help-subtitle">新增員工</div>
      <div class="help-step-list">
        <div class="help-step"><div class="step-num">1</div><div>點左側「員工管理」→ 右上角「+ 新增員工」</div></div>
        <div class="help-step"><div class="step-num">2</div><div>填寫姓名、員工編號（系統自動產生，可修改）、打卡 PIN（至少 6 位數字）</div></div>
        <div class="help-step"><div class="step-num">3</div><div>選擇員工類型（正職月薪 / 兼職時薪）並填入薪資金額</div></div>
        <div class="help-step"><div class="step-num">4</div><div>點「新增員工」→ 員工資料與打卡帳號同時建立完成</div></div>
        <div class="help-step"><div class="step-num">5</div><div><strong>重要：</strong>將員工編號與 PIN 親口告知員工，系統不儲存 PIN 明碼</div></div>
      </div>

      <div class="help-subtitle" style="margin-top:16px;">停用 / 啟用員工</div>
      <ul class="help-list">
        <li>點「停用」→ 員工不再出現於排班與考勤，但歷史記錄保留</li>
        <li>勾選右上角「顯示停用員工」可查看已停用名單，並可點「啟用」恢復</li>
      </ul>
    </section>

    <!-- ── 排班管理 ── -->
    <section id="section-schedule" class="help-section">
      <div class="section-title">📋 排班管理</div>

      <div class="help-subtitle">基本操作</div>
      <div class="help-step-list">
        <div class="help-step"><div class="step-num">1</div><div>點左側「排班管理」，選擇年份與月份</div></div>
        <div class="help-step"><div class="step-num">2</div><div>點格子選擇班別（班別需先在系統設定 → 班別管理中建立）</div></div>
        <div class="help-step"><div class="step-num">3</div><div>支援「塗抹模式」：點按鈕後，按住滑動即可快速連續填入同一班別</div></div>
        <div class="help-step"><div class="step-num">4</div><div>點「儲存排班」完成，員工可在「萬年曆」頁面查看自己的班表</div></div>
      </div>

      <div class="help-subtitle" style="margin-top:16px;">班別設定</div>
      <ul class="help-list">
        <li>至「系統設定 → 班別管理」新增班別，可設定名稱、顏色、時間範圍、計薪時數</li>
        <li>系統內建「休假」與「請假」兩個班別，不可刪除</li>
        <li>計薪時數欄位影響薪資計算（兼職員工適用）</li>
      </ul>
    </section>

    <!-- ── 二段班打卡 ── -->
    <section id="section-split" class="help-section">
      <div class="section-title">⏱ 二段班打卡（兩頭班）</div>

      <div class="help-highlight">
        適用加油站、餐飲業等「上午一段、下午一段」的排班型態，一天有 4 個打卡節點（上1、下1、上2、下2）。
      </div>

      <div class="help-subtitle">設定班別為二段班</div>
      <div class="help-step-list">
        <div class="help-step"><div class="step-num">1</div><div>前往「系統設定 → 班別管理」，新增班別時勾選「二段班」</div></div>
        <div class="help-step"><div class="step-num">2</div><div>填入第一段上/下班時間（例：10:00 / 14:00）以及第二段上/下班時間（例：17:00 / 21:00）</div></div>
        <div class="help-step"><div class="step-num">3</div><div>計薪時數由系統自動計算（兩段時間加總）</div></div>
      </div>

      <div class="help-subtitle" style="margin-top:16px;">員工打卡流程</div>
      <ul class="help-list">
        <li>今日第一次打卡時，系統會自動依排班帶入班別（若有排班資料），不須員工手動選擇</li>
        <li>未排班時，員工自行選擇「單班」或「二段班」後再打卡</li>
        <li>打卡順序：<strong>上班1 → 下班1（休息）→ 上班2 → 下班2</strong>，狀態依序推進，不可跳過</li>
        <li>同一員工 3 分鐘內重複打卡會顯示倒數提示，防止誤按</li>
      </ul>

      <div class="help-note">
        ⚠️ 凌晨 00:00–05:59 的打卡，系統自動歸屬至前一個工作日，不會開新記錄。
      </div>
    </section>

    <!-- ── 時間軸視圖 ── -->
    <section id="section-timeline" class="help-section">
      <div class="section-title">📊 時間軸視圖（甘特圖）</div>

      <div class="help-highlight">
        排班管理頁提供兩種視圖切換：<strong>格狀排班表</strong>（月曆模式）與<strong>時間軸視圖</strong>（甘特圖模式），右上角可隨時切換。
      </div>

      <div class="help-subtitle">時間軸視圖特色</div>
      <ul class="help-list">
        <li><strong>直覺的空班辨識：</strong>二段班在時間軸上自然顯示為兩個獨立色塊，中間留白一眼可見是否有空缺</li>
        <li><strong>人力密度條：</strong>底部橫條圖自動計算每半小時有幾人在班，空白時段立即察覺「鬧空城」</li>
        <li><strong>單日檢視：</strong>上方可切換日期（上一天 / 下一天 / 今天），聚焦當日排班</li>
        <li><strong>主管直接修改：</strong>點擊任何員工列可指派或更改班別，即時生效</li>
      </ul>

      <div class="help-subtitle" style="margin-top:16px;">調整時間軸顯示範圍</div>
      <ul class="help-list">
        <li>前往「系統設定 → 時間軸視圖 — 顯示範圍」設定起始與結束小時</li>
        <li>預設 06:00 → 06:00（顯示完整 24 小時），適合全天候營業</li>
        <li>非 24 小時業者（如餐廳）可設為 10:00 → 22:00，時間軸只顯示這段區間，避免大量空白</li>
        <li>起始與結束相同 = 完整 24 小時；結束小於起始 = 自動視為次日（例：22:00 → 06:00 = 大夜班範圍）</li>
      </ul>
    </section>

    <!-- ── 考勤紀錄 ── -->
    <section id="section-attendance" class="help-section">
      <div class="section-title">📊 考勤紀錄</div>
      <div class="help-highlight">
        考勤紀錄以月為單位，矩陣格式顯示每位員工每天的上下班時間，方便對照。
      </div>
      <ul class="help-list">
        <li>選擇月份後點「載入」，即顯示當月所有員工的打卡記錄</li>
        <li>格子顯示：<span class="badge-green">上班時間</span>（綠）+ <span class="badge-orange">下班時間</span>（橘），補打卡顯示為藍色</li>
        <li>點任何格子可查看詳情，或由主管進行「補打卡 / 修改」（適用忘記打卡情況）</li>
        <li>右側「上班天數」與「時數」欄自動加總</li>
      </ul>

      <div class="help-note">
        ⚠️ 兼職員工若有排班但無打卡記錄，薪資計算時會標示「⚠️ 考勤異常」，需主管確認是忘記打卡還是曠職後再行核算。
      </div>
    </section>

    <!-- ── 薪資計算 ── -->
    <section id="section-payroll" class="help-section">
      <div class="section-title">💰 薪資計算</div>
      <ul class="help-list">
        <li><strong>正職（月薪）：</strong>直接以設定的月薪金額為準</li>
        <li><strong>兼職（時薪）：</strong>依實際打卡時數計算（有打卡才計薪）</li>
        <li>計薪採整數分鐘計算，避免浮點數誤差，多筆加總結果準確</li>
        <li>點「計算薪資」後可檢視結果，確認無誤後點「💾 儲存快照」</li>
        <li>點「📥 匯出 Excel」可下載薪資表格，格式清晰可直接送存</li>
      </ul>
    </section>

    <!-- ── 系統設定 ── -->
    <section id="section-settings" class="help-section">
      <div class="section-title">⚙️ 系統設定</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-top:8px;">
        <div class="help-card">
          <div class="help-card-title">帳號管理</div>
          <div class="help-card-body">管理主管、管理員帳號。員工打卡帳號由「員工管理」統一建立，不在此處操作。</div>
        </div>
        <div class="help-card">
          <div class="help-card-title">部門管理</div>
          <div class="help-card-body">新增或修改部門名稱。每位員工屬於一個部門，排班與考勤均按部門區分。</div>
        </div>
        <div class="help-card">
          <div class="help-card-title">班別管理</div>
          <div class="help-card-body">自訂班別名稱、顏色、時間與計薪時數。可勾選「二段班」讓班別擁有兩段獨立時間，時間軸視圖會自動顯示兩個色塊。</div>
        </div>
        <div class="help-card">
          <div class="help-card-title">員工編號設定</div>
          <div class="help-card-body">可選擇開啟前綴字母（如 A0001、B0002），或使用純數字流水號（0001、0002）。</div>
        </div>
        <div class="help-card">
          <div class="help-card-title">時間軸顯示範圍</div>
          <div class="help-card-body">設定時間軸視圖的起始與結束小時。24 小時業者保持預設（06:00→06:00），非全天業者可縮短至實際營業時段，例如 10:00→22:00。</div>
        </div>
      </div>
    </section>

    <!-- 常見問題 -->
    <section class="help-section">
      <div class="section-title">❓ 常見問題</div>
      <div class="faq-list">
        <div class="faq-item">
          <div class="faq-q">員工忘記 PIN 怎麼辦？</div>
          <div class="faq-a">目前需請主管將員工停用後重新新增（會產生新員工編號），或由管理員透過 Firebase Console 重設密碼。後續版本將新增 PIN 重設功能。</div>
        </div>
        <div class="faq-item">
          <div class="faq-q">員工打卡後記錄顯示時間不對？</div>
          <div class="faq-a">打卡時間由伺服器記錄（台灣時間），與員工手機時鐘無關。若顯示有誤，主管可在「考勤紀錄」頁面點格子進行補打卡修正。</div>
        </div>
        <div class="faq-item">
          <div class="faq-q">兼職員工薪資顯示 ⚠️ 考勤異常？</div>
          <div class="faq-a">代表該員工有排班但無打卡記錄。請確認是忘記打卡（主管到考勤頁補打）或曠職（不計薪），確認後再次執行薪資計算。</div>
        </div>
        <div class="faq-item">
          <div class="faq-q">排班表在手機上看不清楚？</div>
          <div class="faq-a">排班管理與考勤紀錄頁面為桌面/平板優先設計，建議主管使用平板或電腦操作。員工只需使用打卡頁，手機操作完全沒問題。</div>
        </div>
      </div>
    </section>

  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import QRCode from 'qrcode'

const qrDataUrl = ref('')
const punchUrl = ref('')

onMounted(async () => {
  punchUrl.value = window.location.origin + '/punch'
  try {
    qrDataUrl.value = await QRCode.toDataURL(punchUrl.value, {
      width: 180,
      margin: 2,
      color: { dark: '#1e1b4b', light: '#ffffff' },
    })
  } catch (e) {
    console.error('QR Code 產生失敗', e)
  }
})
</script>

<style scoped>
.help-page { max-width: 860px; }

.help-toc { padding: 16px 20px; }
.toc-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 6px;
}
.toc-item {
  display: block;
  padding: 8px 12px;
  background: var(--bg);
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: var(--primary);
  text-decoration: none;
  transition: background 0.15s;
}
.toc-item:hover { background: rgba(99,102,241,0.1); }

.help-section {
  margin-bottom: 32px;
  padding-bottom: 28px;
  border-bottom: 1px solid var(--border);
}
.help-section:last-child { border-bottom: none; }

.section-title {
  font-size: 18px;
  font-weight: 800;
  color: var(--text-primary);
  margin-bottom: 16px;
  padding-left: 12px;
  border-left: 4px solid var(--primary);
}

.help-highlight {
  background: rgba(99,102,241,0.07);
  border-left: 3px solid var(--primary);
  border-radius: 0 8px 8px 0;
  padding: 10px 14px;
  font-size: 13px;
  color: var(--text-secondary);
  margin-bottom: 16px;
  line-height: 1.6;
}

.help-subtitle {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-secondary);
  margin-bottom: 10px;
}

.help-row {
  display: flex;
  gap: 24px;
  align-items: flex-start;
  flex-wrap: wrap;
}

.help-step-list { display: flex; flex-direction: column; gap: 10px; }
.help-step {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  font-size: 14px;
  color: var(--text-secondary);
  line-height: 1.6;
}
.step-num {
  flex-shrink: 0;
  width: 22px; height: 22px;
  border-radius: 50%;
  background: var(--primary);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  display: flex; align-items: center; justify-content: center;
  margin-top: 1px;
}
.step-desc { font-size: 13px; color: var(--text-muted); }

.help-list {
  font-size: 14px;
  color: var(--text-secondary);
  line-height: 1.8;
  padding-left: 20px;
}
.help-list li { margin-bottom: 4px; }

.help-note {
  margin-top: 14px;
  background: rgba(245,158,11,0.08);
  border-left: 3px solid #F59E0B;
  border-radius: 0 8px 8px 0;
  padding: 8px 14px;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.6;
}

/* QR Code box */
.qr-box {
  flex-shrink: 0;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: 220px;
}
.qr-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-secondary);
}
.qr-url {
  font-size: 11px;
  color: var(--text-muted);
  word-break: break-all;
  text-align: center;
}
.qr-loading {
  width: 180px; height: 180px;
  display: flex; align-items: center; justify-content: center;
  color: var(--text-muted); font-size: 13px;
  border: 2px dashed var(--border);
  border-radius: 8px;
}

/* Inline badges */
.badge-green {
  display: inline-block; padding: 1px 8px; border-radius: 4px;
  background: rgba(16,185,129,0.15); color: #10B981; font-size: 12px; font-weight: 600;
}
.badge-orange {
  display: inline-block; padding: 1px 8px; border-radius: 4px;
  background: rgba(245,158,11,0.15); color: #F59E0B; font-size: 12px; font-weight: 600;
}

/* FAQ */
.faq-list { display: flex; flex-direction: column; gap: 12px; }
.faq-item {
  background: var(--bg);
  border-radius: 10px;
  padding: 14px 16px;
}
.faq-q {
  font-size: 14px; font-weight: 700; color: var(--text-primary); margin-bottom: 6px;
}
.faq-a {
  font-size: 13px; color: var(--text-muted); line-height: 1.7;
}

/* Cards */
.help-card {
  background: var(--bg);
  border-radius: 10px;
  padding: 14px 16px;
}
.help-card-title {
  font-size: 13px; font-weight: 700; color: var(--text-secondary); margin-bottom: 6px;
}
.help-card-body { font-size: 12px; color: var(--text-muted); line-height: 1.7; }

/* Code block */
.code-block {
  font-family: monospace;
  font-size: 14px;
  font-weight: 600;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 14px;
  color: var(--primary);
  word-break: break-all;
}

/* Print */
@media print {
  .btn { display: none; }
  .help-section { page-break-inside: avoid; }
}

@media (max-width: 600px) {
  .help-row { flex-direction: column-reverse; }
  .qr-box { width: 100%; }
}
</style>
