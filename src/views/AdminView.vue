<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">⚙️ 系統設定</div>
        <div class="page-subtitle">帳號管理・系統資訊</div>
      </div>
      <button v-if="activeTab === 'users'" class="btn btn-primary" @click="openAddUser">+ 新增帳號</button>
    </div>

    <!-- Tabs -->
    <div class="tabs">
      <button :class="['tab', { active: activeTab === 'users' }]"   @click="activeTab = 'users'">帳號管理</button>
      <button :class="['tab', { active: activeTab === 'depts' }]"   @click="activeTab = 'depts'">部門管理</button>
      <button :class="['tab', { active: activeTab === 'shifts' }]"  @click="activeTab = 'shifts'">班別管理</button>
      <button :class="['tab', { active: activeTab === 'config' }]"  @click="activeTab = 'config'">系統設定</button>
      <button :class="['tab', { active: activeTab === 'info'  }]"   @click="activeTab = 'info'">系統資訊</button>
    </div>

    <!-- ── 帳號管理 Tab ────────────────────────────────── -->
    <div v-if="activeTab === 'users'">
      <div v-if="isDemoMode" class="alert alert-warning" style="margin-bottom: 16px;">
        ⚠️ 目前為本機試用模式，帳號管理需連接 Firebase 才能使用。
      </div>

      <div class="card" style="padding: 0;">
        <div class="table-wrapper" style="border: none;">
          <table class="table">
            <thead>
              <tr>
                <th>姓名</th>
                <th>帳號</th>
                <th>角色</th>
                <th>部門</th>
                <th>狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="loadingUsers">
                <td colspan="6" style="text-align:center; padding: 40px;">
                  <div class="spinner"></div>
                </td>
              </tr>
              <tr v-else-if="users.length === 0">
                <td colspan="6" style="text-align:center; color: var(--text-muted); padding: 40px;">
                  尚無帳號資料
                </td>
              </tr>
              <tr v-for="u in users" :key="u.id">
                <td>
                  <div style="display: flex; align-items: center; gap: 10px;">
                    <div class="user-avatar" style="width:32px;height:32px;font-size:12px;">
                      {{ u.name?.charAt(0) }}
                    </div>
                    {{ u.name }}
                  </div>
                </td>
                <td style="font-size: 12px; color: var(--text-secondary);">{{ usernameDisplay(u.email) }}</td>
                <td>
                  <span class="badge" :class="roleBadgeClass(u.role)">{{ roleLabel(u.role) }}</span>
                </td>
                <td style="color: var(--text-muted);">{{ deptLabel(u.department) }}</td>
                <td>
                  <span class="badge" :style="u.active !== false
                    ? 'background:rgba(16,185,129,0.15);color:#6ee7b7;border-color:rgba(16,185,129,0.3)'
                    : 'background:rgba(239,68,68,0.15);color:#fca5a5;border-color:rgba(239,68,68,0.3)'">
                    {{ u.active !== false ? '啟用' : '停用' }}
                  </span>
                </td>
                <td>
                  <div style="display: flex; gap: 6px;">
                    <button class="btn btn-secondary btn-sm" @click="openEditUser(u)">編輯</button>
                    <button
                      class="btn btn-danger btn-sm"
                      @click="toggleUserActive(u)"
                      :title="u.active !== false ? '停用帳號' : '啟用帳號'"
                    >
                      {{ u.active !== false ? '停用' : '啟用' }}
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ── 部門管理 Tab ──────────────────────────────────── -->
    <div v-if="activeTab === 'depts'">
      <div class="card">
        <div class="card-title" style="margin-bottom:16px;">部門管理</div>

        <!-- 新增部門 -->
        <div style="display:flex;gap:8px;margin-bottom:16px;">
          <input v-model="newDeptName" type="text" class="form-control" placeholder="輸入部門名稱" style="max-width:240px;"
            @keyup.enter="handleAddDept" />
          <button class="btn btn-primary" @click="handleAddDept" :disabled="!newDeptName.trim()">+ 新增</button>
        </div>

        <!-- 部門列表 -->
        <div class="table-wrapper" style="border:none;">
          <table class="table">
            <thead>
              <tr>
                <th>部門名稱</th>
                <th style="width:160px;">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="deptStore.loading">
                <td colspan="2" style="text-align:center;padding:30px;"><div class="spinner"></div></td>
              </tr>
              <tr v-else-if="deptStore.departments.length === 0">
                <td colspan="2" style="text-align:center;color:var(--text-muted);padding:30px;">尚無部門</td>
              </tr>
              <tr v-for="d in deptStore.departments" :key="d.id">
                <td>
                  <input v-if="editingDeptId === d.id" v-model="editingDeptName" type="text"
                    class="form-control" style="max-width:220px;" @keyup.enter="handleSaveDept(d.id)" />
                  <span v-else>{{ d.name }}</span>
                </td>
                <td>
                  <div style="display:flex;gap:6px;">
                    <template v-if="editingDeptId === d.id">
                      <button class="btn btn-primary btn-sm" @click="handleSaveDept(d.id)">儲存</button>
                      <button class="btn btn-secondary btn-sm" @click="editingDeptId = null">取消</button>
                    </template>
                    <template v-else>
                      <button class="btn btn-secondary btn-sm" @click="startEditDept(d)">編輯</button>
                      <button class="btn btn-danger btn-sm" @click="handleRemoveDept(d)"
                        :disabled="deptStore.departments.length <= 1" title="至少保留一個部門">刪除</button>
                    </template>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ── 班別管理 Tab ────────────────────────────────────── -->
    <div v-if="activeTab === 'shifts'">
      <div class="card">
        <div class="card-title" style="margin-bottom:16px;">班別管理</div>

        <!-- 新增班別 -->
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;align-items:flex-end;">
          <div>
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">班別名稱 *</div>
            <input v-model="newShift.name" type="text" class="form-control" placeholder="例：早班" style="max-width:130px;" />
          </div>
          <div>
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">縮寫</div>
            <input v-model="newShift.shortName" type="text" class="form-control" placeholder="早" style="max-width:64px;" maxlength="2" />
          </div>
          <!-- 單班時間 -->
          <template v-if="!newShift.isSplit">
            <div>
              <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">上班時間</div>
              <input v-model="newShift.startTime" type="time" class="form-control" style="max-width:110px;" />
            </div>
            <div>
              <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">下班時間</div>
              <input v-model="newShift.endTime" type="time" class="form-control" style="max-width:110px;" />
            </div>
          </template>
          <!-- 二段班時間 -->
          <template v-else>
            <div>
              <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">第一段上班</div>
              <input v-model="newShift.seg1Start" type="time" class="form-control" style="max-width:110px;" />
            </div>
            <div>
              <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">第一段下班</div>
              <input v-model="newShift.seg1End" type="time" class="form-control" style="max-width:110px;" />
            </div>
            <div>
              <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">第二段上班</div>
              <input v-model="newShift.seg2Start" type="time" class="form-control" style="max-width:110px;" />
            </div>
            <div>
              <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">第二段下班</div>
              <input v-model="newShift.seg2End" type="time" class="form-control" style="max-width:110px;" />
            </div>
          </template>
          <div>
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">休息(分鐘)</div>
            <input v-model.number="newShift.breakMinutes" type="number" min="0" max="120"
              class="form-control" style="max-width:80px;" placeholder="60" />
          </div>
          <div>
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">計薪時數</div>
            <input :value="calcPaidHours(newShift)" readonly class="form-control"
              style="max-width:80px;background:var(--bg-input);color:var(--text-muted);" title="自動計算" />
          </div>
          <div>
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">班型</div>
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;height:36px;">
              <input type="checkbox" v-model="newShift.isSplit" style="width:15px;height:15px;" />
              <span style="font-size:12px;white-space:nowrap;">二段班</span>
            </label>
          </div>
          <div>
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">文字/背景色</div>
            <div style="display:flex;gap:4px;">
              <input v-model="newShift.color" type="color" class="form-control" style="width:40px;height:36px;padding:2px;" />
              <input v-model="newShift.bgColor" type="color" class="form-control" style="width:40px;height:36px;padding:2px;" />
            </div>
          </div>
          <button class="btn btn-primary" @click="handleAddShift" :disabled="!newShift.name.trim()">+ 新增</button>
        </div>

        <!-- 班別列表 -->
        <div class="table-wrapper" style="border:none;">
          <table class="table">
            <thead>
              <tr>
                <th style="width:44px;">預覽</th>
                <th style="min-width:80px;">名稱</th>
                <th style="width:60px;">縮寫</th>
                <th style="width:90px;">上班</th>
                <th style="width:90px;">下班</th>
                <th style="width:80px;">休息(分)</th>
                <th style="width:72px;">計薪時數</th>
                <th style="width:60px;">班型</th>
                <th style="width:72px;">狀態</th>
                <th style="width:120px;">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="shiftStore.loading">
                <td colspan="6" style="text-align:center;padding:30px;"><div class="spinner"></div></td>
              </tr>
              <!-- System shifts (always present, read-only) -->
              <tr v-for="s in SYSTEM_SHIFTS_DISPLAY" :key="s.id" style="opacity:0.6;">
                <td><span class="badge" :style="`background:${s.bgColor};color:${s.color};border-color:${s.color}33;`">{{ s.shortName }}</span></td>
                <td>{{ s.name }}</td>
                <td>{{ s.shortName }}</td>
                <td style="color:var(--text-muted);font-size:12px;" colspan="5">系統預設（不可修改）</td>
                <td><span class="badge" style="background:rgba(16,185,129,0.15);color:#6ee7b7;border-color:rgba(16,185,129,0.3);">啟用</span></td>
                <td style="color:var(--text-muted);font-size:12px;">—</td>
              </tr>
              <!-- Custom shifts -->
              <tr v-for="s in shiftStore.customShifts" :key="s.id">
                <td>
                  <span class="badge" :style="`background:${s.bgColor};color:${s.color};border-color:${s.color}33;`">{{ s.shortName }}</span>
                </td>
                <td>
                  <input v-if="editingShiftId === s.id" v-model="editingShift.name" type="text" class="form-control" style="max-width:110px;" />
                  <span v-else>{{ s.name }}</span>
                </td>
                <td>
                  <input v-if="editingShiftId === s.id" v-model="editingShift.shortName" type="text" class="form-control" style="max-width:52px;" maxlength="2" />
                  <span v-else>{{ s.shortName }}</span>
                </td>
                <td>
                  <template v-if="editingShiftId === s.id">
                    <input v-if="!editingShift.isSplit" v-model="editingShift.startTime" type="time" class="form-control" style="max-width:100px;" />
                    <div v-else style="display:flex;flex-direction:column;gap:2px;">
                      <input v-model="editingShift.seg1Start" type="time" class="form-control" style="max-width:100px;" placeholder="段1上班" />
                      <input v-model="editingShift.seg2Start" type="time" class="form-control" style="max-width:100px;" placeholder="段2上班" />
                    </div>
                  </template>
                  <span v-else style="font-size:12px;">
                    {{ s.isSplit ? (s.seg1Start || '—') + ' / ' + (s.seg2Start || '—') : (s.startTime || '—') }}
                  </span>
                </td>
                <td>
                  <template v-if="editingShiftId === s.id">
                    <input v-if="!editingShift.isSplit" v-model="editingShift.endTime" type="time" class="form-control" style="max-width:100px;" />
                    <div v-else style="display:flex;flex-direction:column;gap:2px;">
                      <input v-model="editingShift.seg1End" type="time" class="form-control" style="max-width:100px;" placeholder="段1下班" />
                      <input v-model="editingShift.seg2End" type="time" class="form-control" style="max-width:100px;" placeholder="段2下班" />
                    </div>
                  </template>
                  <span v-else style="font-size:12px;">
                    {{ s.isSplit ? (s.seg1End || '—') + ' / ' + (s.seg2End || '—') : (s.endTime || '—') }}
                  </span>
                </td>
                <td>
                  <input v-if="editingShiftId === s.id" v-model.number="editingShift.breakMinutes" type="number" min="0" class="form-control" style="max-width:68px;" />
                  <span v-else style="font-size:12px;">{{ s.breakMinutes ?? '—' }}</span>
                </td>
                <td style="font-size:12px;text-align:center;">
                  <span v-if="editingShiftId === s.id" style="color:var(--primary);font-weight:600;">{{ calcPaidHours(editingShift) }}h</span>
                  <span v-else>{{ s.paidHours != null ? s.paidHours + 'h' : '—' }}</span>
                </td>
                <td style="text-align:center;">
                  <label v-if="editingShiftId === s.id" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;">
                    <input type="checkbox" v-model="editingShift.isSplit" style="width:14px;height:14px;" />
                    <span style="font-size:11px;">二段</span>
                  </label>
                  <span v-else-if="s.isSplit" class="badge" style="background:rgba(139,92,246,0.15);color:#c4b5fd;border-color:rgba(139,92,246,0.3);font-size:11px;">二段</span>
                  <span v-else style="color:var(--text-muted);font-size:11px;">單班</span>
                </td>
                <td>
                  <span class="badge" :style="s.active !== false
                    ? 'background:rgba(16,185,129,0.15);color:#6ee7b7;border-color:rgba(16,185,129,0.3)'
                    : 'background:rgba(239,68,68,0.15);color:#fca5a5;border-color:rgba(239,68,68,0.3)'">
                    {{ s.active !== false ? '啟用' : '停用' }}
                  </span>
                </td>
                <td>
                  <div style="display:flex;gap:4px;">
                    <template v-if="editingShiftId === s.id">
                      <button class="btn btn-primary btn-sm" @click="handleSaveShift(s.id)">儲存</button>
                      <button class="btn btn-secondary btn-sm" @click="editingShiftId = null">取消</button>
                    </template>
                    <template v-else>
                      <button class="btn btn-secondary btn-sm" @click="startEditShift(s)">編輯</button>
                      <button class="btn btn-danger btn-sm" @click="handleRemoveShift(s)">刪除</button>
                    </template>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div style="font-size:11px;color:var(--text-muted);margin-top:8px;">「休假」與「請假」為系統預設班別，無法刪除。</div>
      </div>
    </div>

    <!-- ── 系統設定 Tab ────────────────────────────────────── -->
    <div v-if="activeTab === 'config'">
      <div class="card">
        <div class="card-title" style="margin-bottom:16px;">系統設定</div>
        <div class="form-group">
          <label class="form-label">公司名稱</label>
          <input v-model="configForm.companyName" type="text" class="form-control"
            placeholder="例：頂立汽車" style="max-width:320px;" />
          <div style="font-size:11px;color:var(--text-muted);margin-top:4px;">顯示於登入頁、側欄、排班表與 Excel 匯出</div>
        </div>
        <div class="form-group" style="margin-top:16px;">
          <label class="form-label">最低值班人數（平日）</label>
          <div style="display:flex;align-items:center;gap:10px;">
            <input v-model.number="configForm.minDutyStaff" type="number" min="0" max="50"
              class="form-control" style="max-width:100px;" />
            <span style="font-size:12px;color:var(--text-muted);">人 &nbsp;（0 = 不檢查）</span>
          </div>
          <div style="font-size:11px;color:var(--text-muted);margin-top:4px;">平日排班人數低於此值時，排班頁會顯示警告提示</div>
        </div>
        <div class="form-group" style="margin-top:16px;">
          <label class="form-label">週末補休自動標記</label>
          <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
            <input type="checkbox" v-model="configForm.compensatoryEnabled" style="width:16px;height:16px;" />
            <span style="font-size:13px;">員工週六/日值班時，自動將下週二標記為補休</span>
          </label>
        </div>
        <div class="form-group" style="margin-top:16px;">
          <label class="form-label">員工編號前綴</label>
          <label style="display:flex;align-items:center;gap:10px;cursor:pointer;margin-bottom:10px;">
            <input type="checkbox" v-model="configForm.empNoPrefixEnabled" style="width:16px;height:16px;" />
            <span style="font-size:13px;">啟用前綴字母（例：A、EMP）</span>
          </label>
          <div v-if="configForm.empNoPrefixEnabled" style="display:flex;align-items:center;gap:10px;">
            <input v-model="configForm.empNoPrefix" type="text" class="form-control"
              placeholder="例：A" maxlength="3" style="max-width:80px;text-transform:uppercase;font-weight:700;"
              @input="configForm.empNoPrefix = configForm.empNoPrefix.toUpperCase()" />
            <span style="font-size:12px;color:var(--text-muted);">
              格式：{{ configForm.empNoPrefix || 'A' }}<strong>0001</strong>、{{ configForm.empNoPrefix || 'A' }}<strong>0002</strong>...
            </span>
          </div>
          <div v-else style="font-size:12px;color:var(--text-muted);">純4碼流水號：<strong>0001</strong>、<strong>0002</strong>...</div>
        </div>
        <div class="form-group" style="margin-top:16px;">
          <label class="form-label">時間軸視圖 — 顯示範圍</label>
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:13px;color:var(--text-muted);">起始</span>
              <select v-model.number="configForm.timelineStartHour" class="form-control" style="max-width:100px;">
                <option v-for="h in 24" :key="h-1" :value="h-1">{{ String(h-1).padStart(2,'0') }}:00</option>
              </select>
            </div>
            <span style="color:var(--text-muted);">→</span>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:13px;color:var(--text-muted);">結束</span>
              <select v-model.number="configForm.timelineEndHour" class="form-control" style="max-width:100px;">
                <option v-for="h in 24" :key="h-1" :value="h-1">{{ String(h-1).padStart(2,'0') }}:00</option>
              </select>
            </div>
          </div>
          <div style="font-size:11px;color:var(--text-muted);margin-top:6px;">
            結束與起始相同 = 顯示完整 24 小時（適合 24 小時營業）。
            例：餐廳設 10:00 → 22:00，時間軸只顯示這段範圍。
          </div>
        </div>

        <div style="margin-top:20px;">
          <button class="btn btn-primary" @click="handleSaveConfig" :disabled="savingConfig">
            <span v-if="savingConfig" class="spinner" style="width:12px;height:12px;"></span>
            <span v-else>儲存設定</span>
          </button>
        </div>
      </div>
    </div>

    <!-- ── 系統資訊 Tab ─────────────────────────────────── -->
    <div v-if="activeTab === 'info'">
      <div class="card">
        <div class="card-title" style="margin-bottom: 16px;">系統資訊</div>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">公司名稱</span>
            <span>{{ settingsStore.companyName }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">目前部門</span>
            <span>{{ deptStore.departments.map(d => d.name).join('・') || '尚未設定' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label">班別設定</span>
            <span>{{ shiftSummary }}</span>
          </div>
          <div class="info-item"><span class="info-label">一例一休</span><span>自動標示例假日／休息日</span></div>
          <div class="info-item"><span class="info-label">假日資料</span><span>已匯入 2026 年中華民國行政假日</span></div>
          <div class="info-item"><span class="info-label">系統版本</span><span>排班系統 v1.0</span></div>
        </div>
      </div>
    </div>

    <!-- ── 新增 / 編輯帳號 Modal ──────────────────────────── -->
    <div v-if="showUserModal" class="modal-overlay" @click.self="closeModal">
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">{{ editingUser ? '編輯帳號' : '新增帳號' }}</div>
          <button class="modal-close" @click="closeModal">✕</button>
        </div>

        <!-- 新增帳號說明 -->
        <div v-if="!editingUser" class="alert alert-info" style="margin-bottom: 16px; font-size: 12px;">
          ℹ️ 系統將直接在 Firebase Authentication 建立帳號，並設定對應角色與部門。
        </div>

        <div class="form-group">
          <label class="form-label">姓名 *</label>
          <input v-model="userForm.name" type="text" class="form-control" placeholder="員工姓名" />
        </div>

        <div class="form-group">
          <label class="form-label">帳號 * <span style="font-size:11px;color:var(--text-muted);">（系統自動加上 @company.com）</span></label>
          <input
            v-model="userForm.email"
            type="text"
            class="form-control"
            placeholder="例：john（不需輸入 @company.com）"
            :disabled="!!editingUser"
          />
        </div>

        <!-- 密碼：新增帳號時必填 -->
        <div v-if="!editingUser" class="form-group">
          <label class="form-label">密碼 * <span style="font-size:11px;color:var(--text-muted);">（至少 6 個字元）</span></label>
          <div class="password-wrapper">
            <input
              v-model="userForm.password"
              :type="showPwd ? 'text' : 'password'"
              class="form-control"
              placeholder="設定初始密碼"
            />
            <button type="button" class="password-toggle" @click="showPwd = !showPwd">
              {{ showPwd ? '🙈' : '👁' }}
            </button>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">角色</label>
          <select v-model="userForm.role" class="form-control">
            <option value="employee">員工（只能查看）</option>
            <option value="supervisor">主管（可編輯排班）</option>
            <option value="admin">管理員（全部權限）</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">部門</label>
          <select v-model="userForm.department" class="form-control">
            <option v-for="d in deptStore.departments" :key="d.id" :value="d.id">{{ d.name }}</option>
            <option value="all">全部（管理員）</option>
          </select>
        </div>

        <div class="modal-footer">
          <button class="btn btn-secondary" @click="closeModal">取消</button>
          <button class="btn btn-primary" @click="handleSaveUser" :disabled="savingUser">
            <span v-if="savingUser" class="spinner" style="width:12px;height:12px;"></span>
            <span v-else>{{ editingUser ? '儲存變更' : '建立帳號' }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Toast -->
    <div class="toast-container">
      <div v-for="t in toasts" :key="t.id" :class="'toast toast-' + t.type">{{ t.message }}</div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { collection, getDocs, doc, setDoc, updateDoc, query, orderBy } from 'firebase/firestore'
import { db } from '../firebase.js'
import { useAuthStore, useDepartmentStore, useSettingsStore, useShiftStore } from '../stores/index.js'

const authStore = useAuthStore()
const deptStore = useDepartmentStore()
const settingsStore = useSettingsStore()
const shiftStore = useShiftStore()

const SYSTEM_SHIFTS_DISPLAY = [
  { id: 'off',   name: '休假', shortName: '休', color: '#616161', bgColor: '#F5F5F5' },
  { id: 'leave', name: '請假', shortName: '假', color: '#AD1457', bgColor: '#FCE4EC' },
]

const shiftSummary = computed(() =>
  shiftStore.customShifts
    .filter(s => s.active !== false)
    .map(s => s.timeRange ? `${s.name}（${s.timeRange}）` : s.name)
    .join('・') || '尚未設定'
)
const isDemoMode = authStore.isDemoMode

const activeTab  = ref('users')
const users      = ref([])
const loadingUsers = ref(false)
const showUserModal = ref(false)
const editingUser   = ref(null)
const savingUser    = ref(false)
const showPwd       = ref(false)
const toasts        = ref([])

// ── 部門管理 state ───────────────────────────────────────
const newDeptName    = ref('')
const editingDeptId  = ref(null)
const editingDeptName = ref('')

function startEditDept(d) {
  editingDeptId.value   = d.id
  editingDeptName.value = d.name
}
async function handleAddDept() {
  if (!newDeptName.value.trim()) return
  await deptStore.addDepartment(newDeptName.value)
  newDeptName.value = ''
  showToast('✅ 部門已新增', 'success')
}
async function handleSaveDept(id) {
  if (!editingDeptName.value.trim()) return
  await deptStore.updateDepartment(id, editingDeptName.value)
  editingDeptId.value = null
  showToast('✅ 部門已更新', 'success')
}
async function handleRemoveDept(d) {
  if (!window.confirm(`確定刪除「${d.name}」？`)) return
  await deptStore.removeDepartment(d.id)
  showToast(`⛔ 「${d.name}」已刪除`, 'info')
}

// ── 班別管理 state ───────────────────────────────────────
const defaultNewShift = () => ({
  name: '', shortName: '', color: '#1565C0', bgColor: '#E3F2FD',
  timeRange: '', startTime: '', endTime: '', breakMinutes: 60,
  isSplit: false, seg1Start: '', seg1End: '', seg2Start: '', seg2End: ''
})
const newShift        = ref(defaultNewShift())
const editingShiftId  = ref(null)
const editingShift    = ref({})

function calcSegMin(a, b) {
  if (!a || !b) return 0
  const [ah, am] = a.split(':').map(Number)
  const [bh, bm] = b.split(':').map(Number)
  let min = (bh * 60 + bm) - (ah * 60 + am)
  if (min <= 0) min += 24 * 60
  return min
}

function calcPaidHours(s) {
  if (s.isSplit) {
    if (!s.seg1Start || !s.seg1End || !s.seg2Start || !s.seg2End) return '—'
    const total = Math.max(0, calcSegMin(s.seg1Start, s.seg1End) + calcSegMin(s.seg2Start, s.seg2End) - (s.breakMinutes ?? 0))
    return Math.round(total * 10 / 60) / 10
  }
  if (!s.startTime || !s.endTime) return '—'
  const [sh, sm] = s.startTime.split(':').map(Number)
  const [eh, em] = s.endTime.split(':').map(Number)
  let totalMin = (eh * 60 + em) - (sh * 60 + sm)
  if (totalMin <= 0) totalMin += 24 * 60
  const paid = Math.max(0, (totalMin - (s.breakMinutes ?? 0)) / 60)
  return Math.round(paid * 10) / 10
}

function startEditShift(s) {
  editingShiftId.value = s.id
  editingShift.value = {
    name: s.name,
    shortName: s.shortName,
    timeRange: s.timeRange || '',
    startTime: s.startTime || '',
    endTime: s.endTime || '',
    breakMinutes: s.breakMinutes ?? 60,
    isSplit: s.isSplit ?? false,
    seg1Start: s.seg1Start || '',
    seg1End:   s.seg1End   || '',
    seg2Start: s.seg2Start || '',
    seg2End:   s.seg2End   || '',
  }
}
async function handleAddShift() {
  if (!newShift.value.name.trim()) return
  try {
    const payload = { ...newShift.value, paidHours: calcPaidHours(newShift.value) }
    if (payload.isSplit) {
      payload.startTime = payload.seg1Start
      payload.endTime   = payload.seg2End
    }
    await shiftStore.addShift(payload)
    newShift.value = defaultNewShift()
    showToast('✅ 班別已新增', 'success')
  } catch (e) {
    showToast('❌ 新增失敗：' + e.message, 'error')
  }
}
async function handleSaveShift(id) {
  if (!editingShift.value.name?.trim()) {
    showToast('請輸入班別名稱', 'warning'); return
  }
  try {
    const payload = { ...editingShift.value, paidHours: calcPaidHours(editingShift.value) }
    if (payload.isSplit) {
      payload.startTime = payload.seg1Start
      payload.endTime   = payload.seg2End
    }
    await shiftStore.updateShift(id, payload)
    editingShiftId.value = null
    showToast('✅ 班別已更新', 'success')
  } catch (e) {
    showToast('❌ 儲存失敗：' + e.message, 'error')
  }
}
async function handleRemoveShift(s) {
  if (!window.confirm(`確定刪除班別「${s.name}」？\n\n已排入此班別的記錄不會受影響，但排班介面將不再顯示此選項。`)) return
  try {
    await shiftStore.removeShift(s.id)
    showToast(`⛔ 「${s.name}」已刪除`, 'info')
  } catch (e) {
    showToast('❌ 刪除失敗：' + e.message, 'error')
  }
}

// ── 系統設定 state ───────────────────────────────────────
const configForm  = ref({ companyName: '', compensatoryEnabled: false, minDutyStaff: 0, empNoPrefixEnabled: false, empNoPrefix: 'A', timelineStartHour: 6, timelineEndHour: 6 })
const savingConfig = ref(false)

async function handleSaveConfig() {
  if (!configForm.value.companyName.trim()) {
    showToast('請輸入公司名稱', 'warning'); return
  }
  savingConfig.value = true
  try {
    await settingsStore.saveSettings(configForm.value)
    showToast('✅ 設定已儲存', 'success')
  } catch (e) {
    showToast('❌ 儲存失敗：' + e.message, 'error')
  } finally {
    savingConfig.value = false
  }
}

const defaultForm = () => ({
  name: '', email: '', password: '', role: 'employee',
  department: deptStore.departments[0]?.id || ''
})
const userForm = ref(defaultForm())

// ── Fetch ────────────────────────────────────────────────
async function fetchUsers() {
  if (isDemoMode.value) return
  loadingUsers.value = true
  try {
    const q = query(collection(db, 'users'), orderBy('name'))
    const snap = await getDocs(q)
    users.value = snap.docs.map(d => ({ id: d.id, ...d.data() }))
  } catch (e) {
    showToast('❌ 載入帳號失敗：' + e.message, 'error')
  } finally {
    loadingUsers.value = false
  }
}

// ── Modal helpers ────────────────────────────────────────
function openAddUser() {
  editingUser.value = null
  userForm.value = defaultForm()
  showPwd.value = false
  showUserModal.value = true
}

function openEditUser(u) {
  editingUser.value = u
  userForm.value = { name: u.name || '', email: usernameDisplay(u.email || ''), password: '', role: u.role || 'employee', department: u.department || 'sales' }
  showPwd.value = false
  showUserModal.value = true
}

function closeModal() {
  showUserModal.value = false
  editingUser.value = null
}

// ── Create Firebase Auth user via REST API ───────────────
async function createFirebaseAuthUser(email, password) {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    }
  )
  const data = await res.json()
  if (data.error) {
    const msgMap = {
      'EMAIL_EXISTS': '此電子郵件已被使用',
      'INVALID_EMAIL': '電子郵件格式不正確',
      'WEAK_PASSWORD : Password should be at least 6 characters': '密碼至少需要 6 個字元',
      'TOO_MANY_ATTEMPTS_TRY_LATER': '嘗試次數過多，請稍後再試',
    }
    const key = Object.keys(msgMap).find(k => data.error.message.startsWith(k.split(':')[0]))
    throw new Error(key ? msgMap[key] : data.error.message)
  }
  return data.localId // uid
}

// ── Save user ────────────────────────────────────────────
async function handleSaveUser() {
  if (!userForm.value.name.trim()) {
    showToast('請填寫姓名', 'warning'); return
  }
  if (!userForm.value.email.trim()) {
    showToast('請填寫帳號', 'warning'); return
  }
  if (!editingUser.value && !userForm.value.password.trim()) {
    showToast('請設定密碼', 'warning'); return
  }

  savingUser.value = true
  try {
    let uid

    const fullEmail = resolveEmail(userForm.value.email)
    if (editingUser.value) {
      uid = editingUser.value.id
    } else {
      uid = await createFirebaseAuthUser(fullEmail, userForm.value.password)
    }

    await setDoc(doc(db, 'users', uid), {
      name:       userForm.value.name.trim(),
      email:      fullEmail,
      role:       userForm.value.role,
      department: userForm.value.department,
      active:     true,
    }, { merge: true })

    const username = usernameDisplay(fullEmail)
    showToast(editingUser.value ? '✅ 帳號已更新' : `✅ 帳號已建立（${username}）`, 'success')
    closeModal()
    await fetchUsers()
  } catch (e) {
    showToast('❌ ' + e.message, 'error')
  } finally {
    savingUser.value = false
  }
}

// ── Toggle active ────────────────────────────────────────
async function toggleUserActive(u) {
  const newState = u.active === false
  try {
    await updateDoc(doc(db, 'users', u.id), { active: newState })
    showToast(newState ? `✅ ${u.name} 已啟用` : `⛔ ${u.name} 已停用`, 'info')
    await fetchUsers()
  } catch (e) {
    showToast('❌ 操作失敗：' + e.message, 'error')
  }
}

// ── 帳號/Email 轉換工具 ───────────────────────────────────
function resolveEmail(account) {
  const t = account.trim()
  return t.includes('@') ? t : `${t}@company.com`
}
function usernameDisplay(email) {
  if (!email) return '—'
  return email.endsWith('@company.com') ? email.split('@')[0] : email
}

// ── Label helpers ────────────────────────────────────────
function roleLabel(role) {
  return { admin: '管理員', supervisor: '主管', employee: '員工' }[role] || role
}
function roleBadgeClass(role) { return '' }
function deptLabel(deptId) {
  if (deptId === 'all') return '全部'
  return deptStore.departments.find(d => d.id === deptId)?.name || deptId
}

function showToast(message, type = 'info') {
  const id = Date.now()
  toasts.value.push({ id, message, type })
  setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id) }, 3500)
}

onMounted(async () => {
  await Promise.all([fetchUsers(), deptStore.fetchDepartments(), settingsStore.fetchSettings(), shiftStore.fetchShifts()])
  configForm.value.companyName         = settingsStore.companyName
  configForm.value.compensatoryEnabled = settingsStore.compensatoryEnabled
  configForm.value.minDutyStaff        = settingsStore.minDutyStaff
  configForm.value.empNoPrefixEnabled  = settingsStore.empNoPrefixEnabled
  configForm.value.empNoPrefix         = settingsStore.empNoPrefix
  configForm.value.timelineStartHour   = settingsStore.timelineStartHour ?? 6
  configForm.value.timelineEndHour     = settingsStore.timelineEndHour   ?? 6
})
</script>

<style scoped>
.info-grid { display: flex; flex-direction: column; gap: 12px; }
.info-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-light);
  font-size: 13px;
}
.info-label {
  min-width: 120px;
  font-weight: 600;
  color: var(--text-muted);
  flex-shrink: 0;
}
.password-wrapper { position: relative; }
.password-toggle {
  position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
  background: none; border: none; cursor: pointer; font-size: 15px; color: #8A97A8;
  padding: 4px;
}
.password-toggle:hover { color: #4A5568; }
</style>
