import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/index.js'

const routes = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('../views/LoginView.vue'),
    meta: { requiresAuth: false }
  },
  {
    path: '/punch',
    name: 'Punch',
    component: () => import('../views/PunchView.vue'),
    meta: { requiresAuth: false }
  },
  {
    path: '/',
    component: () => import('../views/AppLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'Dashboard',
        component: () => import('../views/DashboardView.vue')
      },
      {
        path: 'schedule',
        name: 'Schedule',
        component: () => import('../views/ScheduleView.vue')
      },
      {
        path: 'calendar',
        name: 'Calendar',
        component: () => import('../views/CalendarView.vue')
      },
      {
        path: 'employees',
        name: 'Employees',
        component: () => import('../views/EmployeesView.vue'),
        meta: { requiresSupervisor: true }
      },
      {
        path: 'clockin',
        name: 'ClockIn',
        component: () => import('../views/ClockInView.vue'),
      },
      {
        path: 'attendance',
        name: 'Attendance',
        component: () => import('../views/AttendanceView.vue'),
        meta: { requiresSupervisor: true }
      },
      {
        path: 'payroll',
        name: 'Payroll',
        component: () => import('../views/PayrollView.vue'),
        meta: { requiresSupervisor: true }
      },
      {
        path: 'admin',
        name: 'Admin',
        component: () => import('../views/AdminView.vue'),
        meta: { requiresAdmin: true }
      },
      {
        path: 'help',
        name: 'Help',
        component: () => import('../views/HelpView.vue'),
      }
    ]
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  // 等待認證初始化
  if (authStore.loading) {
    await authStore.initAuth()
  }

  if (to.meta.requiresAuth !== false && !authStore.user) {
    return '/login'
  } else if (to.meta.requiresAdmin && !authStore.isAdmin) {
    return '/'
  } else if (to.meta.requiresSupervisor && !authStore.isSupervisor) {
    return '/'
  } else if (to.path === '/login' && authStore.user) {
    return '/'
  }
})

export default router
