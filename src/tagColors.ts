import type { TagColor } from '@/types'

/** Палитра из 9 цветов для тегов; ключ используется и как CSS-класс `tag-<key>` (см. TickerTable.vue). */
export const TAG_COLORS: { key: TagColor; label: string }[] = [
  { key: 'red', label: 'Красный' },
  { key: 'orange', label: 'Оранжевый' },
  { key: 'amber', label: 'Жёлтый' },
  { key: 'green', label: 'Зелёный' },
  { key: 'teal', label: 'Бирюзовый' },
  { key: 'blue', label: 'Синий' },
  { key: 'purple', label: 'Фиолетовый' },
  { key: 'pink', label: 'Розовый' },
  { key: 'black', label: 'Чёрный' },
]
