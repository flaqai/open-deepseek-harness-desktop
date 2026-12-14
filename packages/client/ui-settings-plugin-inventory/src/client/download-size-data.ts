/** Generated cold npm archive estimates. Refresh with scripts/generate-capability-download-sizes.ts. */
export const downloadSizeData: {
  schema: number
  generatedAt: string
  scope: string
  choices: Record<string, {
    specs: readonly string[]
    targets: Record<string, {
      downloadBytes: number | null
      additionalUnknown: boolean
      packageCount: number
      warnings: readonly string[]
    }>
  }>
} = {
  'schema': 1,
  'generatedAt': '2026-12-14T10:55:10.076Z',
  'scope': 'npm-tarballs-no-cache',
  'choices': {
    'browser-use-playwright-attach': {
      'specs': [
        '@deepseek-ai/dsh-experimental-browser-use-playwright-mcp@0.3.0-rc.2',
      ],
      'targets': {
        'darwin-arm64': {
          'downloadBytes': 4133246,
          'additionalUnknown': false,
          'packageCount': 9,
          'warnings': [],
        },
        'darwin-x64': {
          'downloadBytes': 4133246,
          'additionalUnknown': false,
          'packageCount': 9,
          'warnings': [],
        },
        'win32-x64': {
          'downloadBytes': 4133246,
          'additionalUnknown': false,
          'packageCount': 9,
          'warnings': [],
        },
        'linux-x64': {
          'downloadBytes': 4133246,
          'additionalUnknown': false,
          'packageCount': 9,
          'warnings': [],
        },
      },
    },
    'browser-use-devtools-attach': {
      'specs': [
        '@deepseek-ai/dsh-experimental-browser-use-chrome-devtools-mcp@0.3.0-rc.2',
      ],
      'targets': {
        'darwin-arm64': {
          'downloadBytes': 2551005,
          'additionalUnknown': false,
          'packageCount': 7,
          'warnings': [],
        },
        'darwin-x64': {
          'downloadBytes': 2551005,
          'additionalUnknown': false,
          'packageCount': 7,
          'warnings': [],
        },
        'win32-x64': {
          'downloadBytes': 2551005,
          'additionalUnknown': false,
          'packageCount': 7,
          'warnings': [],
        },
        'linux-x64': {
          'downloadBytes': 2551005,
          'additionalUnknown': false,
          'packageCount': 7,
          'warnings': [],
        },
      },
    },
    'browser-use-stagehand': {
      'specs': [
        '@deepseek-ai/dsh-experimental-browser-use-stagehand-native@0.3.0-rc.2',
      ],
      'targets': {
        'darwin-arm64': {
          'downloadBytes': 9278018,
          'additionalUnknown': false,
          'packageCount': 85,
          'warnings': [],
        },
        'darwin-x64': {
          'downloadBytes': 9278018,
          'additionalUnknown': false,
          'packageCount': 85,
          'warnings': [],
        },
        'win32-x64': {
          'downloadBytes': 9278018,
          'additionalUnknown': false,
          'packageCount': 85,
          'warnings': [],
        },
        'linux-x64': {
          'downloadBytes': 9278018,
          'additionalUnknown': false,
          'packageCount': 85,
          'warnings': [],
        },
      },
    },
    'auto-review': {
      'specs': [
        '@deepseek-ai/dsh-experimental-auto-review@0.3.0-rc.2',
      ],
      'targets': {
        'darwin-arm64': {
          'downloadBytes': 134431,
          'additionalUnknown': false,
          'packageCount': 2,
          'warnings': [],
        },
        'darwin-x64': {
          'downloadBytes': 134431,
          'additionalUnknown': false,
          'packageCount': 2,
          'warnings': [],
        },
        'win32-x64': {
          'downloadBytes': 134431,
          'additionalUnknown': false,
          'packageCount': 2,
          'warnings': [],
        },
        'linux-x64': {
          'downloadBytes': 134431,
          'additionalUnknown': false,
          'packageCount': 2,
          'warnings': [],
        },
      },
    },
    'workbuddy': {
      'specs': [
        'dsh-workbuddy-connect@0.5.0',
      ],
      'targets': {
        'darwin-arm64': {
          'downloadBytes': 86952,
          'additionalUnknown': false,
          'packageCount': 1,
          'warnings': [],
        },
        'darwin-x64': {
          'downloadBytes': 86952,
          'additionalUnknown': false,
          'packageCount': 1,
          'warnings': [],
        },
        'win32-x64': {
          'downloadBytes': 86952,
          'additionalUnknown': false,
          'packageCount': 1,
          'warnings': [],
        },
        'linux-x64': {
          'downloadBytes': 86952,
          'additionalUnknown': false,
          'packageCount': 1,
          'warnings': [],
        },
      },
    },
    'browser-use-playwright-visible': {
      'specs': [
        '@deepseek-ai/dsh-experimental-browser-use-playwright-mcp@0.3.0-rc.2',
        '@deepseek-ai/dsh-browser-use@0.3.0-rc.2',
      ],
      'targets': {
        'darwin-arm64': {
          'downloadBytes': 4140929,
          'additionalUnknown': false,
          'packageCount': 10,
          'warnings': [],
        },
        'darwin-x64': {
          'downloadBytes': 4140929,
          'additionalUnknown': false,
          'packageCount': 10,
          'warnings': [],
        },
        'win32-x64': {
          'downloadBytes': 4140929,
          'additionalUnknown': false,
          'packageCount': 10,
          'warnings': [],
        },
        'linux-x64': {
          'downloadBytes': 4140929,
          'additionalUnknown': false,
          'packageCount': 10,
          'warnings': [],
        },
      },
    },
    'browser-use-devtools-visible': {
      'specs': [
        '@deepseek-ai/dsh-experimental-browser-use-chrome-devtools-mcp@0.3.0-rc.2',
        '@deepseek-ai/dsh-browser-use@0.3.0-rc.2',
      ],
      'targets': {
        'darwin-arm64': {
          'downloadBytes': 2558688,
          'additionalUnknown': false,
          'packageCount': 8,
          'warnings': [],
        },
        'darwin-x64': {
          'downloadBytes': 2558688,
          'additionalUnknown': false,
          'packageCount': 8,
          'warnings': [],
        },
        'win32-x64': {
          'downloadBytes': 2558688,
          'additionalUnknown': false,
          'packageCount': 8,
          'warnings': [],
        },
        'linux-x64': {
          'downloadBytes': 2558688,
          'additionalUnknown': false,
          'packageCount': 8,
          'warnings': [],
        },
      },
    },
    'computer-use-native': {
      'specs': [
        '@deepseek-ai/dsh-experimental-computer-use-cua-driver-native@0.3.0-rc.2',
        '@deepseek-ai/dsh-computer-use@0.3.0-rc.2',
      ],
      'targets': {
        'darwin-arm64': {
          'downloadBytes': 23156132,
          'additionalUnknown': false,
          'packageCount': 27,
          'warnings': [],
        },
        'darwin-x64': {
          'downloadBytes': 23171994,
          'additionalUnknown': false,
          'packageCount': 27,
          'warnings': [],
        },
        'win32-x64': {
          'downloadBytes': 14060217,
          'additionalUnknown': false,
          'packageCount': 27,
          'warnings': [],
        },
        'linux-x64': {
          'downloadBytes': 18428743,
          'additionalUnknown': false,
          'packageCount': 27,
          'warnings': [],
        },
      },
    },
    'computer-use-mcp': {
      'specs': [
        '@deepseek-ai/dsh-experimental-computer-use-cua-driver-mcp@0.3.0-rc.2',
        '@deepseek-ai/dsh-computer-use@0.3.0-rc.2',
      ],
      'targets': {
        'darwin-arm64': {
          'downloadBytes': 4493617,
          'additionalUnknown': true,
          'packageCount': 22,
          'warnings': [
            'The standalone CUA Driver application is not measured by npm archive metadata',
          ],
        },
        'darwin-x64': {
          'downloadBytes': 4493617,
          'additionalUnknown': true,
          'packageCount': 22,
          'warnings': [
            'The standalone CUA Driver application is not measured by npm archive metadata',
          ],
        },
        'win32-x64': {
          'downloadBytes': 4493617,
          'additionalUnknown': true,
          'packageCount': 22,
          'warnings': [
            'The standalone CUA Driver application is not measured by npm archive metadata',
          ],
        },
        'linux-x64': {
          'downloadBytes': 4493617,
          'additionalUnknown': true,
          'packageCount': 22,
          'warnings': [
            'The standalone CUA Driver application is not measured by npm archive metadata',
          ],
        },
      },
    },
    'codex': {
      'specs': [
        '@deepseek-ai/dsh-subagent-codex@0.3.0-rc.2',
        '@openai/codex@0.153.4',
      ],
      'targets': {
        'darwin-arm64': {
          'downloadBytes': 115854665,
          'additionalUnknown': false,
          'packageCount': 9,
          'warnings': [],
        },
        'darwin-x64': {
          'downloadBytes': 123726386,
          'additionalUnknown': false,
          'packageCount': 9,
          'warnings': [],
        },
        'win32-x64': {
          'downloadBytes': 141677739,
          'additionalUnknown': false,
          'packageCount': 9,
          'warnings': [],
        },
        'linux-x64': {
          'downloadBytes': 129454490,
          'additionalUnknown': false,
          'packageCount': 9,
          'warnings': [],
        },
      },
    },
    'claude-code': {
      'specs': [
        '@deepseek-ai/dsh-subagent-claude-code@0.3.0-rc.2',
        '@anthropic-ai/claude-agent-sdk@0.3.263',
      ],
      'targets': {
        'darwin-arm64': {
          'downloadBytes': 94207913,
          'additionalUnknown': false,
          'packageCount': 108,
          'warnings': [],
        },
        'darwin-x64': {
          'downloadBytes': 98208627,
          'additionalUnknown': false,
          'packageCount': 108,
          'warnings': [],
        },
        'win32-x64': {
          'downloadBytes': 106728897,
          'additionalUnknown': false,
          'packageCount': 108,
          'warnings': [],
        },
        'linux-x64': {
          'downloadBytes': 103881912,
          'additionalUnknown': false,
          'packageCount': 108,
          'warnings': [],
        },
      },
    },
  },
}
