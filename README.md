# «Окоём» — сайт девелопера новостроек, собранный ИИ

Демо: **https://okoem.demo.antonkulakov.com**

Сайт вымышленного девелопера премиальных новостроек в Подмосковье: 5 ЖК, каталог квартир с фильтрами, шахматки, планировки, ипотечный калькулятор, ход строительства. Код, тексты, данные и проверки сделал Claude Code: 12 параллельных зон-агентов работали по общей спецификации. Фото и рендеры сделаны в Higgsfield. Компания, ЖК, цены и контакты выдуманы.

- Astro 7, статическая сборка: 843 страницы, 670 лотов, 43 планировки в SVG из геометрии
- Lighthouse 100/100/100/100 на 54 шаблонах, мобайл и десктоп (108 из 108 замеров)
- 2 038 e2e-тестов Playwright и 5 000+ unit-тестов
- SEO под Яндекс и Google: JSON-LD, фиды YML/YRL, программные посадочные
- 214-ФЗ, 38-ФЗ и 152-ФЗ: оговорки к ценам и ставкам, согласия, cookie
- Ресерч, спецификация с журналом из 148 решений, интеграция 12 зон, независимое ревью по 6 направлениям

Подробно: [docs/REPORT.md](docs/REPORT.md). Бриф: [docs/BRIEF.md](docs/BRIEF.md). Спецификация: [docs/spec/SPEC.md](docs/spec/SPEC.md).

## Запуск

Нужны Node 24 и [Git LFS](https://git-lfs.com): фото лежат в LFS.

```bash
git lfs install
git clone https://github.com/kulakowka/okoem-realty-site.git
cd okoem-realty-site/site
npm ci
npm run dev
```

Откроется http://localhost:4300. Прод-сборка — `npm run build`, остальные команды описаны в [docs/REPORT.md](docs/REPORT.md).

Автор: [Антон Кулаков](https://antonkulakov.com) · [YouTube](https://www.youtube.com/@antonkulakovcom) · [Telegram](https://t.me/antonkulakovcom)
