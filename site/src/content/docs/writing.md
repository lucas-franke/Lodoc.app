---
title: Writing notes
description: Blocks, shortcuts, links between notes, tags, covers and a note's history.
order: 2
---

A note is made of blocks: paragraphs, headings, lists, checklists, quotes, callouts, code, tables, images and files. Each block can be moved by its handle on the left.

<figure class="shot">
  <img src="../img/editor-light.png" class="dark:hidden" alt="A note with headings and a checklist, and the slash menu open" width="1280" height="800" loading="lazy" />
  <img src="../img/editor-dark.png" class="hidden dark:block" alt="" width="1280" height="800" loading="lazy" />
</figure>

## Blocks and shortcuts

- Type `/` at the start of a line to pick a block. In front of a line that has text, it changes that line: `/h3` makes it a heading.
- `/today` puts in the date, `/now` the date with the time, in the format you choose in [Settings › Editor](#editor-settings).
- `:` and the start of a word finds an emoji, like `:smile`.
- Markdown shortcuts work as you type: `#`, `##` or `###` and a space for a heading, `-` for a list, `1.` for a numbered list, `[]` for a checklist, `>` for a quote.
- Select text to make it bold, italic, a link and more. `Ctrl` + `K` turns selected text into a link.
- Typed arrows become arrows: `->` →, `<-` ←, `<->` ↔, `=>` ⇒. Press `Backspace` right after to keep what you typed, or turn it off in [Settings › Editor](#editor-settings).
- Paste or drop images straight into a note, or type `/image` and pick one or several. They are made smaller as they come in, so notes stay light.

## Callouts

A callout is a soft coloured box for a tip, a warning or something you don't want to miss. Type `/callout` to add one. Click its icon to switch between *Note*, *Tip*, *Success* and *Warning*; Tip takes the colour of your tint.

**Download as .md** writes callouts the way GitHub and Obsidian do (`> [!TIP]`), and importing Markdown turns such boxes back into callouts.

## Links between notes

Type `@` and pick a note to link to it, or type a new name to create that note. A link always shows the note's current title. At the bottom of every note, **Linked from** lists the notes that link to it.

## Tags

Write a tag anywhere in the text, like `#idea`, and the note gets it. Typing `#` after a space suggests the tags you already use. You can also add tags with **Add tag** under the title. Every tag has a page with all its notes: `Ctrl`-click a tag in the text, or find it under **Tags** in the sidebar.

Taking a tag out of the text removes it again. Tags added with **Add tag** stay until you remove them there. Tags in code and plain numbers like `#1` don't count.

A tag's page sorts and filters its notes like a folder. The ⋯ beside the tag's name (or a right-click on the tag in the sidebar; press and hold on a phone) changes the tag everywhere:

- **Rename** gives every note the new name, also where the tag is written in the text. If the new name is a tag you already use, the two are merged, after a question.
- **Remove from all notes** takes the tag off every note, and the message offers **Undo**. Where it is written in a note's text it stays as text.

## Covers

Every note gets a colour gradient as its cover. Click the cover to pick another gradient, an illustration, upload an image, drop an image file on it, or remove it. The illustrations are little scenes with Lodoc's small shapes: shopping, a calendar, a board, the beach, reading and a quiet night. They have their own colours in dark mode. **Shuffle** picks another gradient or illustration at random. On cards, a gradient the note got by itself is a thin band of colour at the top; one you picked, an illustration or an image is the card's cover.

## Templates

**New…** next to *New note* (on the overview and a folder's page) starts a note from a template, with a ready-made structure: meeting notes, a daily journal, a project plan or a to-do list. The empty lines say what goes there.

Any note can be a template of its own: choose **Use as template** in its menu (`…`). It appears under *Your templates*, and new notes from it start as a copy.

A template can leave things open, written as in Obsidian. They are filled in when you use it:

- `{{title}}`: the new note's title. Lodoc asks for it first.
- `{{date}}` and `{{time}}`: today's date and the time, also in a format of your own, such as `{{date:DD.MM.YYYY}}` or `{{date:dddd}}`.
- `{{yesterday}}` and `{{tomorrow}}`: the days around it.

To put a template into a note you already have, type `/` and its name. To have **Today's journal** start from one, choose **Use for Today's journal** in its menu, or pick it in **Settings › Editor**.

## History

Lodoc keeps earlier versions of each note: when you change a note, the version it had before is kept, at most every 10 minutes. Choose **History…** in a note's menu to see them and put one back. What the note said just before is kept too, so restoring can be undone. History stays on this device for 90 days and isn't part of backups.

## Editor settings

**Settings › Editor** shows the characters that open a menu while you write, and has the settings for writing:

- **Typed arrows**: whether `->` becomes →.
- **Check spelling**: whether your browser underlines words it doesn't know, in notes and on boards.
- **Date** and **Time**: how they are written, from `2 Jan 2027` to `2027-01-02`, and with 24 hours or AM and PM. This counts everywhere in Lodoc: for `/today` and `/now`, the titles of new meeting notes, things you share to Lodoc, and when a note was edited. Dates already in your notes are text and stay as they are. `{{date}}` and `{{time}}` in templates have formats of their own, see [Templates](#templates).
- **Today's journal**: the template a new day starts from.

These settings are for the device you are on; only the journal's template is the same on all devices you [sync](../sync/). A backup contains them, and only *Replace* takes them over.

## Little helpers

- Under the title: when the note was last edited and how many words it has.
- Notes with three or more headings show an **On this page** outline on wide screens.
- **Download as .md** in a note's menu saves it as a Markdown file.
