// Every keyboard shortcut, in one list: shown in the app (ShortcutsDialog, "?") and in the docs (site/, Keyboard shortcuts).

export const SHORTCUT_GROUPS: { title: string; items: [keys: string[], what: string][] }[] = [
  {
    title: 'Everywhere',
    items: [
      [['Ctrl', 'K'], 'Search and commands'],
      [['Ctrl', 'Alt', 'N'], 'New note in the folder you are in'],
      [['Ctrl', 'Alt', 'J'], "Today's journal"],
      [['Ctrl', '\\'], 'Show or hide the sidebar'],
      [['Ctrl', ','], 'Settings'],
      [['Esc'], 'Leave Settings or Activity, back to where you were'],
      [['?'], 'All keyboard shortcuts'],
    ],
  },
  {
    title: 'In a note',
    items: [
      [['/'], 'Insert a block (heading, list, table, image…)'],
      [['#', 'Space'], 'Heading (## and ### for smaller ones)'],
      [['-', 'Space'], 'Bulleted list'],
      // Two keys, not "[]": side by side in one key cap the brackets read as a box
      [['[', ']', 'Space'], 'Checklist'],
      [['Ctrl', 'K'], 'Link (with text selected)'],
    ],
  },
  {
    title: 'On a board',
    items: [
      [['N'], 'Add a note card (T text, S sticky note, I image, F frame, D shapes and UML)'],
      [['A'], 'Draw an arrow: click where it starts, then where it points'],
      [['Ctrl', 'Z'], 'Undo'],
      [['Ctrl', 'Shift', 'Z'], 'Redo (also Ctrl Y)'],
      [['Ctrl', 'C'], 'Copy the selected items (Ctrl X cuts them)'],
      [['Ctrl', 'V'], 'Paste items, an image or text'],
      [['Ctrl', 'D'], 'Duplicate the selected items'],
      [['Ctrl', 'A'], 'Select everything on the board'],
      [['Shift', 'Drag'], 'Select several items (Ctrl-click adds one)'],
      [['Alt', 'Drag'], 'Move without snapping to other items'],
      [['←', '→'], 'Move the selected items (with Shift further)'],
      [['Shift', 'F10'], 'Menu for the selected items (or right-click)'],
      [['Delete'], 'Remove the selected items (notes are kept)'],
      [['Double-click'], 'Edit a card in place'],
      [['Esc'], 'Finish editing, or clear the selection'],
    ],
  },
]
