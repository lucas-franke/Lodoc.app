---
title: Backups and moving devices
description: Where your notes are stored, how to keep a copy, and how to bring them to another device or from another app.
order: 6
---

Lodoc stores everything in your browser, on this device. Nothing is sent anywhere unless you set up [sync with your own server](../sync/), which also means a backup is up to you. The backup button at the bottom of the sidebar, next to **Settings**, shows when you made the last backup (it turns amber when one is due). Its menu has **Export…** and **Import…**, each a dialog with every way out or in, and **Backup & sync settings…**, which opens **Settings → Backup & sync**.

That section starts with **Where your notes are kept safe**: each place in a row, with how it stands. There are three ways:

- **Your own server** (recommended if you have one): your notes on all your devices, and a backup on the server every day. With it, the backup button shows a cloud and no reminder comes. See [Sync with your own server](../sync/#backups-on-your-server).
- **A folder on this device**, written whenever something changes (Chrome and Edge, on a computer or Android). Optional once a server keeps backups.
- **A backup file** you export now and then.

## Export and import

- **Export… → Backup file** saves notes, folders, boards and their images as one file, `lodoc-2026-10-20.json`. The backup button in the sidebar shows when you made the last one.
- **Import… → Backup file** reads such a file, shows what it holds next to what Lodoc holds now, and asks how to bring it in:
  - **Merge** adds it to what you have. If a note or board is in both, the more recently edited one is kept. What you deleted here since stays deleted, and your look and settings stay as they are.
  - **Replace all…** removes everything first, the Trash included, and takes the file's notes, look and [Editor settings](../writing/#editor-settings). It asks once more and names what will be deleted. The message that follows offers **Undo**, which brings everything back as long as you haven't closed or reloaded Lodoc.
- While Lodoc is still empty, a backup is imported right away, without the question.

## Automatic backup

In Chrome and Edge, on a computer or Android, **Settings → Backup & sync → Choose a folder…** writes a backup into a folder you choose whenever something changes, one file per day. The last 7 are kept. The section then shows the chosen folder with **Change…** beside it, and when it last saved with **Back up now**; **Stop** is at the end. After the browser restarts it may ask once before writing again: the section then offers **Resume**.

## Moving notes between phone and computer

Each device keeps its own notes. To bring them to another one:

1. On the first device, **Export… → Backup file**.
2. Get the file to the other device however suits you: a cable, email to yourself, a cloud drive, a chat with yourself.
3. There, use **Import… → Backup file** and choose **Merge**.

It's a copy, not a sync: after that, each device carries on on its own. A note deleted on the first device stays on the other until you delete it there too.

## Keep data safe in this browser

**Keep data safe** in **Settings → Backup & sync** asks the browser not to clear Lodoc's data when space runs low. Once the browser agrees, it shows **Kept safe** instead; browsers keep this for good, so there is nothing to turn off. If it says no, it often agrees later, once Lodoc is installed or used more often. The section also shows how much space Lodoc uses in this browser.

## Coming from another app

**Import…** in the backup menu has, under *From other apps*, **Markdown files** for `.md` files or a `.zip`, such as a Notion export, and on a computer **A Markdown folder** for a whole folder, such as an Obsidian vault. They are also under **Import** in **Settings → Backup & sync** and in the command palette (`Ctrl` + `K`).

- Folders become folders.
- A first heading becomes the title. In an Obsidian vault it's the file name, as in Obsidian.
- Tags from the file's front matter are kept.
- Images that come along end up in the notes.
- `[[Wiki links]]` and links between the files become links between notes.

From an Obsidian vault, templates and daily notes keep working too: the notes in its template folder appear under *Your templates*, with `{{title}}`, `{{date}}` and the simple Templater fields filled in when you use them, and **Today's journal** finds your daily notes and starts new ones from your template. If you already keep a journal in Lodoc, it stays as it is. Templater scripts don't run; they stay in the text.

Notes you imported before stay as they are. To bring a vault in anew, import it again: it lands in a folder of its own, and you can then delete the old one.

## The other way round

**Export… → Markdown** in the backup menu saves every note as a Markdown file, in its folders, as one `.zip`. **Download as .md** in a note's menu saves one note, and a folder's menu saves the folder as a `.zip`.
