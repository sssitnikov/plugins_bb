# plugins_bb

[Task Deck](task-deck/README.md) добавляет в BB цветные папки, дерево сабтредов, выбор моделей OpenCode, пересылку сообщений и просмотр лога треда.

## Установка

Нужны BB с Plugin SDK 0.6.255, CLI bb и Node.js 25. Из корня репозитория выполните команды ниже.

```sh
cd task-deck
npm ci
npm run check
npm test
bb plugin build
npm run smoke
bb plugin install .
bb settings ui set sidebar.threadListProvider task-deck/folders
```

Для возврата к стандартному списку выполните `bb settings ui set sidebar.threadListProvider thread-list/thread-list`.

## Журналы и резервная копия

На macOS запустите [Logs.command](Logs.command) и нажмите Enter для просмотра лога Task Deck или введите ID другого установленного плагина. Для выхода нажмите Ctrl+C.

В [каталоге](PLUGINS.md) перечислены комплектные плагины BB. Их код поставляется с приложением. Чтобы сохранить пакеты из своей установки, выполните `python3 backup.py`. Скрипт создаст новую папку в домашнем каталоге, скопирует файлы пакетов BB и пропустит сторонние плагины. Скрипт не экспортирует данные аккаунта и историю тредов.
