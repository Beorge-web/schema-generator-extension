# Privacy Policy for API Schema Generator

Last Updated: 26.11.2026

## 1. Data Collection
This extension processes JSON responses locally within your browser. It does not send response contents or editor data to external servers. JSON samples can contain personal information supplied by the user or returned by a monitored website.

## 2. Network Request Monitoring
- The extension only monitors network requests on the active tab when explicitly enabled by the user
- All request data is processed locally in your browser
- No data is sent to external servers
- Captured Network responses are kept in memory and are cleared when the source tab closes or the extension service worker stops

## 3. Data Storage
- JSON samples and editor preferences are saved locally in IndexedDB, separately for each browser tab
- Closing the popup does not clear the workspace
- Closing the source tab while the extension is active removes its saved workspace
- Browser startup and extension installation or updates clear saved workspaces
- Generated schemas are recomputed from saved samples
- Files are downloaded only when the user requests an export

## 4. Third-Party Services
This extension does not integrate with or send data to any third-party services.

## 5. Changes to This Privacy Policy
If we make any changes to this privacy policy, we will update the "Last Updated" date above.

## 6. Contact
If you have any questions about this privacy policy, you can create an issue in our GitHub repository.

## 7. Permissions Usage
The extension requires certain permissions which are used as follows:
- `debugger`: Used only for monitoring network requests
- `activeTab`: Used to access and monitor the current tab when activated

All operations are performed locally within your browser. The extension does not transmit data externally.

---

# Политика конфиденциальности для API Schema Generator

Дата последнего обновления: 26.11.2026

## 1. Сбор данных
Расширение обрабатывает JSON-ответы локально в браузере. Оно не отправляет содержимое ответов и данные редактора на внешние серверы. JSON-примеры могут содержать персональные данные, которые пользователь вставил сам или получил от отслеживаемого сайта.

## 2. Мониторинг сетевых запросов
- Расширение отслеживает сетевые запросы только на активной вкладке при явном включении пользователем
- Все данные запросов обрабатываются локально в вашем браузере
- Никакие данные не отправляются на внешние серверы
- Перехваченные ответы Network хранятся в памяти и удаляются при закрытии исходной вкладки или остановке фонового процесса расширения

## 3. Хранение данных
- JSON-примеры и настройки редактора сохраняются локально в IndexedDB отдельно для каждой вкладки браузера
- Закрытие popup не удаляет сохранённое состояние
- Закрытие исходной вкладки при работающем расширении удаляет её сохранённое состояние
- Запуск браузера, установка и обновление расширения очищают сохранённые состояния
- Расширение заново строит схемы из сохранённых примеров
- Файлы скачиваются только по команде пользователя

## 4. Сторонние сервисы
Это расширение не интегрируется и не отправляет данные сторонним сервисам.

## 5. Изменения в политике конфиденциальности
При внесении изменений в эту политику конфиденциальности мы обновим дату "Последнего обновления" выше.

## 6. Контакты
Если у вас есть вопросы по поводу этой политики конфиденциальности, вы можете создать issue в нашем репозитории GitHub.

## 7. Использование разрешений
Расширение требует определенных разрешений, которые используются следующим образом:
- `debugger`: Используется только для мониторинга сетевых запросов
- `activeTab`: Используется для доступа и мониторинга текущей вкладки при активации

Все операции выполняются локально в браузере. Расширение не передаёт данные внешним службам.
