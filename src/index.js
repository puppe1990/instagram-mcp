#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'

import { igImage, igMe, igMedia, igPosts, igProfileEdit, igPublish, igVideo } from './tools.js'

export function buildTools(deps = {}) {
  const opts = () => ({
    fetchImpl: deps.fetchImpl,
    configPath: deps.configPath,
    env: deps.env,
  })
  return [
    {
      name: 'ig_me',
      description:
        'Conta logada no Instagram web (username, nome, bio, site). Sem e-mail/telefone.',
      schema: {},
      run: async (args) => igMe(args, opts()),
    },
    {
      name: 'ig_posts',
      description:
        'Lista os posts do grid de um perfil Instagram. url é @usuario ou instagram.com/{usuario}; vazio usa a conta logada.',
      schema: {
        url: z
          .string()
          .optional()
          .describe('URL instagram.com/{usuario} ou @usuario; vazio = conta logada'),
        limit: z.number().int().positive().optional().describe('para a grade após N posts'),
      },
      run: async (args) => igPosts(args, opts()),
    },
    {
      name: 'ig_media',
      description: 'Ficha de um post/reel do Instagram (URL /p/ /reel(s)/ /tv/ ou shortcode).',
      schema: {
        url: z.string().describe('URL instagram.com/p|/reel(s)|/tv/ ou shortcode'),
      },
      run: async (args) => igMedia(args, opts()),
    },
    {
      name: 'ig_image',
      description:
        'Sobe uma foto jpeg/png para um post do feed. path é arquivo local. Só use quando o usuário pedir para publicar ou subir foto.',
      schema: {
        path: z.string().describe('caminho local da imagem jpeg ou png'),
      },
      run: async (args) => igImage(args, opts()),
    },
    {
      name: 'ig_video',
      description:
        'Sobe um reel mp4 (capa jpeg opcional; sem capa o ffmpeg tira o 1º frame 1080×1920 yuvj420p). Só use quando o usuário pedir para publicar ou subir reel.',
      schema: {
        path: z.string().describe('caminho local do vídeo mp4'),
        cover: z.string().optional().describe('caminho local da capa jpeg'),
      },
      run: async (args) => igVideo(args, opts()),
    },
    {
      name: 'ig_publish',
      description:
        'Publica um jpeg (ig_image) ou um reel (ig_video + productType clips). Só use quando o usuário pedir para publicar. Reel: se pending, não republicar o mesmo uploadId — use ig_posts. Tool timeout 180s.',
      schema: {
        uploadId: z.string().describe('upload_id devolvido por ig_image ou ig_video'),
        caption: z.string().optional().describe('legenda do post'),
        disableComments: z.boolean().optional().describe('desliga comentários; padrão false'),
        productType: z
          .enum(['feed', 'clips'])
          .optional()
          .describe('feed para foto, clips para reel; padrão feed'),
        pollAttempts: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('tentativas de configure_to_clips; padrão 24'),
        pollMs: z
          .number()
          .int()
          .positive()
          .optional()
          .describe('espera entre tentativas em ms; padrão 7000'),
      },
      run: async (args) => igPublish(args, opts()),
    },
    {
      name: 'ig_profile_edit',
      description:
        'Edita bio, nome, username ou site da conta logada. Só use quando o usuário pedir para editar o perfil.',
      schema: {
        biography: z.string().optional().describe('bio'),
        firstName: z.string().optional().describe('nome de exibição'),
        username: z.string().optional().describe('username sem @'),
        externalUrl: z.string().optional().describe('site do perfil'),
        chainingEnabled: z.boolean().optional().describe('contas sugeridas'),
      },
      run: async (args) => igProfileEdit(args, opts()),
    },
  ]
}

export const TOOLS = buildTools()

function asToolResult(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
}

function asToolError(error) {
  return { content: [{ type: 'text', text: error.message }], isError: true }
}

function registerIgTool(server, tool) {
  server.tool(tool.name, tool.description, tool.schema, async (args) => {
    try {
      return asToolResult(await tool.run(args))
    } catch (error) {
      return asToolError(error)
    }
  })
}

/** Stdio MCP with ig_me, ig_posts, ig_media, ig_image, ig_video, ig_publish, ig_profile_edit.
 * @example createServer({ fetchImpl, configPath, env: {} })
 */
export function createServer(deps = {}) {
  const server = new McpServer({ name: 'instagram', version: '1.0.0' })
  for (const tool of buildTools(deps)) registerIgTool(server, tool)
  return server
}

async function main() {
  const server = createServer()
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error('instagram MCP Server running on stdio')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(console.error)
}
