import { Hono } from 'hono'
import { createMcpHandler } from 'mcp-handler'
import { ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { loadComponentDoc, loadLlmsFullTxt, loadLlmsTxt } from './services/docs.js'

const app = new Hono()

// Create MCP handler
const handler = createMcpHandler(
  (server) => {
    // Регистрируем ресурс для llms.txt (структурированный список ключевых страниц)
    server.registerResource(
      'primevue-llms-txt',
      new ResourceTemplate('primevue://llms-txt', { list: undefined }),
      {
        title: 'PrimeVue LLMs.txt',
        description: 'Структурированный список ключевых страниц документации PrimeVue (llms.txt)',
      },
      async (uri) => ({
        contents: [
          {
            uri: uri.href,
            mimeType: 'text/plain',
            text: await loadLlmsTxt(),
          },
        ],
      })
    )

    // Регистрируем ресурс для llms-full.txt (полная документация)
    server.registerResource(
      'primevue-llms-full-txt',
      new ResourceTemplate('primevue://llms-full-txt', { list: undefined }),
      {
        title: 'PrimeVue LLMs Full Documentation',
        description: 'Полная документация PrimeVue (llms-full.txt)',
      },
      async (uri) => ({
        contents: [
          {
            uri: uri.href,
            mimeType: 'text/plain',
            text: await loadLlmsFullTxt(),
          },
        ],
      })
    )

    // Регистрируем ресурс для документации компонента в формате Markdown
    server.registerResource(
      'primevue-component',
      new ResourceTemplate('primevue://component/{componentName}', {
        list: undefined,
      }),
      {
        title: 'PrimeVue Component Documentation',
        description: 'Документация компонента PrimeVue в формате Markdown',
      },
      async (uri, { componentName }) => {
        let accText = ''
        if (Array.isArray(componentName)) {
          for (const name of componentName) {
            accText += await loadComponentDoc(name)
          }
        } else {
          accText = await loadComponentDoc(componentName)
        }
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: 'text/plain',
              text: accText,
            },
          ],
        }
      }
    )

    // Регистрируем инструмент для получения документации компонента
    server.tool(
      'get-primevue-component',
      'Get PrimeVue Component Documentation',
      {
        componentName: z
          .string()
          .describe(
            'Название компонента PrimeVue (например: menu, button, datatable, dialog). Имя должно быть в нижнем регистре.'
          ),
      },
      async ({ componentName }) => {
        try {
          const content = await loadComponentDoc(componentName)
          const output = {
            success: true,
            componentName,
            content,
          }

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(output, null, 2),
              },
            ],
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : 'Unknown error'
          const output = {
            success: false,
            componentName,
            error: errorMessage,
          }

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(output, null, 2),
              },
            ],
          }
        }
      }
    )

    // Регистрируем инструмент для получения llms.txt
    server.tool(
      'get-primevue-llms-txt',
      'Get PrimeVue LLMs.txt',
      {},
      async () => {
        try {
          const content = await loadLlmsTxt()
          console.log({ content })
          const output = {
            success: true,
            content,
          }

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(output, null, 2),
              },
            ],
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : 'Unknown error'
          const output = {
            success: false,
            error: errorMessage,
          }

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(output, null, 2),
              },
            ],
          }
        }
      }
    )

    // Регистрируем инструмент для получения llms-full.txt
    server.tool(
      'get-primevue-llms-full-txt',
      'Get PrimeVue LLMs Full Documentation',
      {},
      async () => {
        try {
          const content = await loadLlmsFullTxt()
          const output = {
            success: true,
            content,
          }

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(output, null, 2),
              },
            ],
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : 'Unknown error'
          const output = {
            success: false,
            error: errorMessage,
          }

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(output, null, 2),
              },
            ],
          }
        }
      }
    )

    // Регистрируем инструмент для поиска в документации
    server.tool(
      'search-primevue-docs',
      'Search PrimeVue Documentation',
      {
        query: z
          .string()
          .describe('Поисковый запрос (ключевое слово или фраза)'),
      },
      async ({ query }) => {
        try {
          const docs = await loadLlmsFullTxt()
          const queryLower = query.toLowerCase()
          const lines = docs.split('\n')

          const matches: string[] = []
          let excerpt = ''

          // Ищем строки, содержащие запрос
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].toLowerCase().includes(queryLower)) {
              matches.push(lines[i])
              // Берем контекст вокруг найденной строки
              if (!excerpt) {
                const start = Math.max(0, i - 2)
                const end = Math.min(lines.length, i + 3)
                excerpt = lines.slice(start, end).join('\n')
              }
              // Ограничиваем количество совпадений
              if (matches.length >= 10) {
                break
              }
            }
          }

          const output = {
            found: matches.length > 0,
            matches: matches.length > 0 ? matches.slice(0, 10) : undefined,
            excerpt: excerpt || undefined,
          }

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(output, null, 2),
              },
            ],
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : 'Unknown error'
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify(
                  {
                    found: false,
                    error: errorMessage,
                  },
                  null,
                  2
                ),
              },
            ],
          }
        }
      }
    )

    // Регистрируем промпт для работы с PrimeVue
    server.registerPrompt(
      'primevue-help',
      {
        title: 'PrimeVue Help Prompt',
        description: 'Создает промпт для получения помощи по PrimeVue',
        argsSchema: {
          topic: z
            .string()
            .optional()
            .describe('Конкретная тема или вопрос о PrimeVue'),
        },
      },
      ({ topic }) => {
        const basePrompt = `Ты помощник по PrimeVue - библиотеке компонентов для Vue.js.
Используй документацию PrimeVue для ответа на вопросы.
${topic ? `Пользователь спрашивает о: ${topic}` : 'Помоги пользователю с PrimeVue.'}

Документация PrimeVue доступна через:
- Ресурс primevue://llms-txt для структурированного списка ключевых страниц
- Ресурс primevue://llms-full-txt для полной документации
- Ресурс primevue://component/{componentName} для документации конкретного компонента в Markdown
- Инструменты для получения документации и поиска.`

        return {
          messages: [
            {
              role: 'user',
              content: {
                type: 'text',
                text: basePrompt,
              },
            },
          ],
        }
      }
    )
  },
  {
    serverInfo: {
      name: 'vue-prime-mcp',
      version: '1.0.0',
    },
  },
  {
    basePath: '/',
    maxDuration: 60,
    verboseLogs: true,
  }
)

// Mount MCP handler on /mcp route (it handles transport internally)
app.all('/mcp/*', async (c) => {
  return await handler(c.req.raw)
})

// Keep the original welcome route
app.get('/', (c) => {
  return c.json({
    message: 'Hono MCP Server - PrimeVue Documentation',
    endpoints: {
      mcp: '/mcp',
      description:
        'MCP server with PrimeVue documentation resources and tools',
    },
    resources: [
      'primevue-llms-txt',
      'primevue-llms-full-txt',
      'primevue-component',
    ],
    tools: [
      'get-primevue-component',
      'get-primevue-llms-txt',
      'get-primevue-llms-full-txt',
      'search-primevue-docs',
    ],
    prompts: ['primevue-help'],
  })
})

export default app