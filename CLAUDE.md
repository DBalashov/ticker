# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev         # Vite dev server (http://localhost:5173), проксирует /api/yahoo -> Yahoo Finance
npm run build       # vue-tsc -b && vite build
npm run typecheck   # vue-tsc -b --noEmit
npm run deploy      # build + wrangler pages deploy dist --branch=production (нужен `wrangler login` или CLOUDFLARE_API_TOKEN)
```

Тестов и линтера в проекте нет.

## Деплой (Cloudflare Pages)

`wrangler.toml` задаёт `pages_build_output_dir = "dist"`. Прод-прокси к Yahoo Finance — Cloudflare Pages Function `functions/api/yahoo/[[path]].ts` (маршрут `/api/yahoo/*`, зеркалит dev-прокси из `vite.config.ts`), поэтому `VITE_YAHOO_BASE` в проде можно не задавать — работает тот же относительный `/api/yahoo`. Локально функцию можно проверить через `npx wrangler pages dev dist`. Типы для functions — отдельный `tsconfig.functions.json` (`@cloudflare/workers-types`), подключён ссылкой в корневом `tsconfig.json`, поэтому покрывается `npm run typecheck`.

`wrangler pages deploy` помечает деплой как production, только если указанная ветка совпадает с production-веткой проекта в Cloudflare. Для этого проекта (direct upload, без Git-интеграции) production-веткой зафиксирована `production` — так её назвал wrangler при самом первом деплое, ещё до того как в репозитории появился git (ветка `main` в Cloudflare никак не связана с локальной git-веткой этого репозитория и считается обычной preview-веткой). `npm run deploy` передаёт `--branch=production` явно, поэтому деплой всегда идёт в production. Если production-ветка в настройках Cloudflare Pages когда-нибудь изменится — обновить флаг здесь и в `package.json`.

## Stack

SPA: Vue 3 (`<script setup>`) + TypeScript (strict) + Vite 7, **PrimeVue 4.x** (не 5) с темой Aura из `@primeuix/themes`, графики через `primevue/chart` (Chart.js). Алиас `@` -> `src`. Компоненты PrimeVue импортируются явно (без auto-import).

## Architecture

- **Данные** (`src/api/`): `marketData.ts` — фасад (`fetchTicker(symbol, period)`, `searchSymbols(query)`, `PERIODS`); `yahoo.ts` — единственный источник (Yahoo Finance `/v8/finance/chart` и `/v1/finance/search` через `VITE_YAHOO_BASE`, по умолчанию `/api/yahoo`; в dev проксируется Vite (`vite.config.ts`), в проде — Cloudflare Pages Function `functions/api/yahoo/[[path]].ts`, т.к. у Yahoo нет CORS). При сетевой ошибке откатывается на демо-данные из `mock.ts` (`source: 'demo'`, UI показывает тег «Демо-данные»); `VITE_DATA_SOURCE=mock` включает демо принудительно. Несуществующий тикер -> `SymbolNotFoundError`, без отката. Провайдеры были разнесены по модулям и возвращают общий `TickerData` (`src/types.ts`) — новый источник можно добавить как отдельный модуль и ветку в фасаде.
- `src/composables/useWatchlist.ts` — модульный singleton-стейт (без Pinia): список тикеров, период, теги, количество акций и курс €/$ в localStorage, реактивные `rows`, отбрасывание устаревших ответов после смены периода. Обновление данных — только вручную (кнопка «Обновить») или при добавлении/смене периода; автообновления по таймеру нет. Реактивные строки нужно получать через `rows.value[symbol]` (прокси) — сырой объект после присваивания не отслеживается.
- `src/components/TickerTable.vue` — PrimeVue `DataTable`: строки приводятся к плоскому `FlatRow` (для сортировки); изменение за период считается от `baseline` (закрытие перед началом периода). Мобильная адаптация: `useMediaQuery('(max-width: 767px)')` скрывает колонку спарклайна и абсолютное изменение; полный график — в раскрываемой строке. Колонка «Тикер» имеет `width: 100%`, иначе `max-width` у «Цена»/«Изм.» не работает при авто-раскладке таблицы.
- `src/components/PriceChart.vue` — обёртка над `Chart`; режим `mini` — спарклайн без осей; цвета Chart.js берутся из CSS-токенов PrimeVue и пересчитываются при смене темы (`useDarkMode`, класс `.app-dark` на `<html>`).
