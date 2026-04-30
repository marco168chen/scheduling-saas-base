<template>
  <div :class="['app-layout', { 'sidebar-collapsed': collapsed }]">
    <!-- Mobile overlay -->
    <div v-if="sidebarOpen" class="sidebar-overlay" @click="sidebarOpen = false"></div>

    <!-- Sidebar -->
    <aside :class="['sidebar', { open: sidebarOpen, collapsed }]">

      <!-- Logo area -->
      <div class="sidebar-logo">
        <div class="sidebar-logo-icon">🚗</div>
        <transition name="label-fade">
          <div v-if="!collapsed" class="sidebar-logo-text">
            <div class="sidebar-logo-title">{{ settingsStore.companyName }}</div>
            <div class="sidebar-logo-sub">內部排班系統</div>
          </div>
        </transition>
      </div>

      <nav class="sidebar-nav">
        <!-- 主選單 section -->
        <div
          class="sidebar-section-header"
          @click="navOpen = !navOpen"
          :title="collapsed ? '主選單' : ''"
        >
          <span v-if="!collapsed" class="section-label">主選單</span>
          <span v-if="!collapsed" class="section-chevron" :class="{ open: navOpen }">›</span>
          <span v-else class="section-dot">•</span>
        </div>

        <transition name="section-slide">
          <div v-show="navOpen || collapsed">
            <router-link
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              :class="['nav-item', { active: $route.path === item.to || $route.path.startsWith(item.to + '/') }]"
              @click="sidebarOpen = false"
              :title="collapsed ? item.label : ''"
            >
              <span class="nav-icon">{{ item.icon }}</span>
              <transition name="label-fade">
                <span v-if="!collapsed" class="nav-label">{{ item.label }}</span>
              </transition>
            </router-link>
          </div>
        </transition>

        <!-- 管理 section -->
        <template v-if="authStore.isSupervisor">
          <div
            class="sidebar-section-header"
            style="margin-top: 8px;"
            @click="adminOpen = !adminOpen"
            :title="collapsed ? '管理' : ''"
          >
            <span v-if="!collapsed" class="section-label">管理</span>
            <span v-if="!collapsed" class="section-chevron" :class="{ open: adminOpen }">›</span>
            <span v-else class="section-dot">•</span>
          </div>

          <transition name="section-slide">
            <div v-show="adminOpen || collapsed">
              <router-link
                to="/employees"
                :class="['nav-item', { active: $route.path === '/employees' }]"
                @click="sidebarOpen = false"
                :title="collapsed ? '員工管理' : ''"
              >
                <span class="nav-icon">👥</span>
                <transition name="label-fade">
                  <span v-if="!collapsed" class="nav-label">員工管理</span>
                </transition>
              </router-link>

              <router-link
                to="/attendance"
                :class="['nav-item', { active: $route.path === '/attendance' }]"
                @click="sidebarOpen = false"
                :title="collapsed ? '考勤紀錄' : ''"
              >
                <span class="nav-icon">📊</span>
                <transition name="label-fade">
                  <span v-if="!collapsed" class="nav-label">考勤紀錄</span>
                </transition>
              </router-link>

              <router-link
                to="/payroll"
                :class="['nav-item', { active: $route.path === '/payroll' }]"
                @click="sidebarOpen = false"
                :title="collapsed ? '薪資計算' : ''"
              >
                <span class="nav-icon">💰</span>
                <transition name="label-fade">
                  <span v-if="!collapsed" class="nav-label">薪資計算</span>
                </transition>
              </router-link>

              <router-link
                v-if="authStore.isAdmin"
                to="/admin"
                :class="['nav-item', { active: $route.path === '/admin' }]"
                @click="sidebarOpen = false"
                :title="collapsed ? '系統設定' : ''"
              >
                <span class="nav-icon">⚙️</span>
                <transition name="label-fade">
                  <span v-if="!collapsed" class="nav-label">系統設定</span>
                </transition>
              </router-link>
            </div>
          </transition>
        </template>
      </nav>

      <!-- User info -->
      <div class="sidebar-user" :class="{ collapsed }">
        <div class="user-avatar">{{ userInitial }}</div>
        <transition name="label-fade">
          <div v-if="!collapsed" class="user-info">
            <div class="user-name">{{ authStore.userProfile?.name || '使用者' }}</div>
            <div class="user-role">{{ roleLabel }}</div>
          </div>
        </transition>
        <button v-if="!collapsed" class="logout-btn" @click="handleLogout" title="登出">🚪</button>
      </div>
    </aside>

    <!-- Main Content -->
    <div class="main-content">
      <!-- Topbar -->
      <header class="topbar">
        <button class="sidebar-toggle-btn" @click="toggleSidebar" :title="isMobile ? '選單' : (collapsed ? '展開' : '收合')">
          {{ toggleIcon }}
        </button>

        <div class="topbar-breadcrumb">
          <span v-if="isMobile" class="topbar-company">{{ settingsStore.companyName }}</span>
          <span v-else class="topbar-page">{{ currentPageTitle }}</span>
        </div>
        <div class="topbar-right">
          <span class="topbar-date">{{ currentDateStr }}</span>
          <span v-if="isMobile" class="topbar-page-mobile">{{ currentPageTitle }}</span>
        </div>
      </header>

      <!-- Page content -->
      <main class="page-content">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore, useSettingsStore } from '../stores/index.js'
import { WEEKDAY_NAMES } from '../utils/holidays.js'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const settingsStore = useSettingsStore()

const sidebarOpen = ref(false)   // mobile
const collapsed = ref(false)     // desktop collapse
const navOpen = ref(true)        // 主選單 section open
const adminOpen = ref(true)      // 管理 section open

const windowWidth = ref(window.innerWidth)
const isMobile = computed(() => windowWidth.value <= 768)
const toggleIcon = computed(() => {
  if (isMobile.value) return sidebarOpen.value ? '✕' : '☰'
  return collapsed.value ? '▶' : '◀'
})

function toggleSidebar() {
  if (isMobile.value) {
    sidebarOpen.value = !sidebarOpen.value
  } else {
    collapsed.value = !collapsed.value
    localStorage.setItem('sidebarCollapsed', collapsed.value ? '1' : '0')
  }
}

const onResize = () => { windowWidth.value = window.innerWidth }

// 恢復上次的收合狀態
collapsed.value = localStorage.getItem('sidebarCollapsed') === '1'

const navItems = [
  { to: '/', icon: '🏠', label: '儀表板' },
  { to: '/schedule', icon: '📋', label: '排班管理' },
  { to: '/calendar', icon: '📅', label: '萬年曆' },
  { to: '/clockin', icon: '🕐', label: '打卡' },
  { to: '/help', icon: '📖', label: '使用說明' },
]

const pageTitles = {
  '/': '儀表板',
  '/schedule': '排班管理',
  '/calendar': '萬年曆',
  '/employees': '員工管理',
  '/clockin': '打卡',
  '/attendance': '考勤紀錄',
  '/payroll': '薪資計算',
  '/admin': '系統設定',
  '/help': '使用說明',
}

const currentPageTitle = computed(() => pageTitles[route.path] || '排班系統')

const roleLabel = computed(() => {
  const roles = { admin: '管理員', supervisor: '主管', employee: '員工' }
  return roles[authStore.userProfile?.role] || '員工'
})

const userInitial = computed(() => {
  const name = authStore.userProfile?.name || '?'
  return name.charAt(0)
})

const currentDateStr = computed(() => {
  const now = new Date()
  const y = now.getFullYear() - 1911
  const m = now.getMonth() + 1
  const d = now.getDate()
  const w = WEEKDAY_NAMES[now.getDay()]
  return `民國 ${y} 年 ${m} 月 ${d} 日 (週${w})`
})

async function handleLogout() {
  await authStore.logout()
  router.push('/login')
}

onMounted(() => {
  settingsStore.fetchSettings()
  window.addEventListener('resize', onResize)
})
onUnmounted(() => window.removeEventListener('resize', onResize))
</script>

<style scoped>
/* ── Sidebar collapse transitions ──────────────────── */
.sidebar-logo {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 20px 16px 16px;
  border-bottom: 1px solid var(--sidebar-border);
  min-height: 64px;
  overflow: hidden;
}
.sidebar-logo-text { overflow: hidden; white-space: nowrap; }

/* Section headers */
.sidebar-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 16px;
  cursor: pointer;
  user-select: none;
  margin-top: 4px;
}
.sidebar-section-header:hover { background: rgba(0,0,0,0.04); border-radius: 6px; }

.section-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--sidebar-muted);
}
.section-chevron {
  font-size: 14px;
  color: var(--sidebar-muted);
  transition: transform 0.2s;
  transform: rotate(90deg);
}
.section-chevron.open { transform: rotate(-90deg); }

.section-dot {
  font-size: 16px;
  color: var(--sidebar-muted);
  display: block;
  text-align: center;
  width: 100%;
}

/* Collapsed sidebar */
.sidebar.collapsed {
  width: 60px !important;
}
.sidebar.collapsed .sidebar-section-header {
  justify-content: center;
  padding: 6px 0;
}
.sidebar.collapsed .nav-item {
  justify-content: center;
  padding: 10px 0;
}
.sidebar.collapsed .sidebar-user {
  justify-content: center;
  padding: 12px 0;
}

/* app-layout adjusts margin */
.app-layout.sidebar-collapsed .main-content {
  margin-left: 60px;
}

/* nav-item label */
.nav-label { flex: 1; }

/* Toggle button in topbar */
.sidebar-toggle-btn {
  background: none;
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-muted);
  font-size: 11px;
  cursor: pointer;
  padding: 4px 8px;
  transition: all 0.15s;
  line-height: 1;
}
.sidebar-toggle-btn:hover {
  background: var(--bg);
  color: var(--primary);
  border-color: var(--primary-light);
}

/* Topbar items */
.topbar {
  display: flex;
  align-items: center;
  gap: 12px;
}
.topbar-breadcrumb { flex: 1; }
.topbar-page { font-weight: 600; font-size: 15px; color: var(--text-primary); }
.topbar-company { font-weight: 700; font-size: 15px; color: var(--text-primary); }
.topbar-date {
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
  background: var(--bg);
  padding: 4px 10px;
  border-radius: 20px;
  border: 1px solid var(--border);
}
.topbar-right { display: flex; align-items: center; gap: 12px; }

/* Label fade animation */
.label-fade-enter-active, .label-fade-leave-active { transition: opacity 0.15s, width 0.2s; }
.label-fade-enter-from, .label-fade-leave-to { opacity: 0; width: 0; overflow: hidden; }

/* Section slide */
.section-slide-enter-active, .section-slide-leave-active { transition: all 0.2s ease; overflow: hidden; }
.section-slide-enter-from, .section-slide-leave-to { opacity: 0; max-height: 0; }
.section-slide-enter-to, .section-slide-leave-from { opacity: 1; max-height: 300px; }

/* User area collapsed */
.sidebar-user.collapsed { gap: 0; }

@media (max-width: 768px) {
  .sidebar-toggle-btn { font-size: 20px; padding: 4px 10px; min-width: 40px; }
  .topbar-date { display: none; }
  .topbar-page-mobile {
    font-size: 12px;
    color: var(--text-muted);
    background: var(--bg);
    padding: 3px 8px;
    border-radius: 12px;
    border: 1px solid var(--border);
  }
  .app-layout.sidebar-collapsed .main-content { margin-left: 0; }
}
@media (min-width: 769px) {
  .topbar-company { display: none; }
  .topbar-page-mobile { display: none; }
}
</style>
