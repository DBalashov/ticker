import { ref, watchEffect } from 'vue'

const STORAGE_KEY = 'ticker:dark'
const DARK_CLASS = 'app-dark'

function initial(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved !== null) return saved === '1'
  } catch {
    /* localStorage недоступен */
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

const isDark = ref(initial())

watchEffect(() => {
  document.documentElement.classList.toggle(DARK_CLASS, isDark.value)
  try {
    localStorage.setItem(STORAGE_KEY, isDark.value ? '1' : '0')
  } catch {
    /* localStorage недоступен */
  }
})

export function useDarkMode() {
  return { isDark, toggle: () => (isDark.value = !isDark.value) }
}
