export const plans = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Для тих, хто тільки починає',
    priceMonthly: 0,
    priceYearly: 0,
    features: [
      { text: 'До 3 інвойсів на місяць' },
      { text: '1 клієнт', soon: true },
      { text: 'Базовий таймер часу' },
      { text: 'Базовий податковий календар' },
      { text: 'Ручне введення доходів' },
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Для регулярної роботи з клієнтами',
    priceMonthly: 249,
    priceYearly: 199,
    badge: 'ПОПУЛЯРНИЙ',
    features: [
      { text: 'Необмежені інвойси (UA/EN) і клієнти' },
      { text: 'Автопідтягування годин з таймера в інвойс' },
      { text: 'Автоімпорт доходів з Monobank і курс НБУ', soon: true },
      { text: 'Нагадування про податки в Telegram і email', soon: true },
      { text: 'Автонагадування клієнтам про оплату', soon: true },
      { text: 'Декларація XML/PDF і розширені звіти' },
    ],
  },
  {
    id: 'business',
    name: 'Business',
    tagline: 'Для більшого обсягу роботи',
    priceMonthly: 629,
    priceYearly: 499,
    features: [
      { text: 'Усе з Pro' },
      { text: 'До 5 ФОП в одному кабінеті' },
      { text: 'Спільний доступ для бухгалтера' },
      { text: 'Облік часу команди (до 5 осіб)' },
      { text: 'API для інтеграцій', soon: true },
      { text: 'Пріоритетна підтримка', soon: true },
    ],
  },
]

export const planName = (plan) => plans.find((item) => item.id === String(plan || '').toLowerCase())?.name || 'Free'
