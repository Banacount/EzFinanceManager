import { BrowserWindow } from 'electron/main';

export const windowRibbon = [
  {
    label: 'File',
    submenu: [
      {
        label: 'Change Date',
        accelerator: '',
        click: () => {
          const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
          if (mainWindow) mainWindow.webContents.send('open-change-date-modal');
        }
      },
      { type: 'separator' },
      { role: 'quit' }
    ]
  },
  {
    label: 'Debug',
    submenu: [
      { role: 'toggleDevTools' }
    ]
  },
];
