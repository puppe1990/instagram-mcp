import { z } from 'zod'

import {
  igAccounts,
  igConvert,
  igImage,
  igInsights,
  igMe,
  igMedia,
  igPosts,
  igProfileEdit,
  igProfilePic,
  igPublish,
  igSwitch,
  igVideo,
} from './tools.js'

function clientOpts(deps) {
  return {
    fetchImpl: deps.fetchImpl,
    configPath: deps.configPath,
    env: deps.env,
  }
}

function igMeDef(deps) {
  return {
    name: 'ig_me',
    description: 'Conta logada no Instagram web (username, nome, bio, site). Sem e-mail/telefone.',
    schema: {},
    run: async (args) => igMe(args, clientOpts(deps)),
  }
}

function igAccountsDef(deps) {
  return {
    name: 'ig_accounts',
    description:
      'Lista as contas Instagram ligadas na sessão web (Switch accounts). Sem foto, sem Facebook.',
    schema: {},
    run: async (args) => igAccounts(args, clientOpts(deps)),
  }
}

function igSwitchDef(deps) {
  return {
    name: 'ig_switch',
    description:
      'Troca a sessão web para outro handle ligado e grava o cookie em ~/.config/instagram/config.json. Só use quando o usuário pedir para trocar de conta.',
    schema: {
      username: z.string().describe('username sem @ da conta ligada'),
    },
    run: async (args) => igSwitch(args, clientOpts(deps)),
  }
}

function igConvertDef(deps) {
  return {
    name: 'ig_convert',
    description:
      'Converte a conta logada para profissional (Business ou Creator) e deixa o perfil público. categoryId é o id da categoria (ex. Software 2211). Só use quando o usuário pedir para converter a conta. Contato, WhatsApp e Facebook Page ficam fora.',
    schema: {
      categoryId: z.string().describe('id da categoria profissional (ex. 2211 Software)'),
      accountType: z
        .enum(['business', 'creator'])
        .optional()
        .describe('business ou creator; padrão business'),
      showCategory: z.boolean().optional().describe('mostra a categoria no perfil; padrão true'),
    },
    run: async (args) => igConvert(args, clientOpts(deps)),
  }
}

function igInsightsDef(deps) {
  return {
    name: 'ig_insights',
    description:
      'Dashboard profissional da conta logada (views, viewers, reach, interações, visitas ao perfil, seguidores, views por tipo de mídia e top conteúdo). timeframe 7, 14, 30 ou 90; padrão 30. Só conta Business/Creator.',
    schema: {
      timeframe: z
        .union([z.literal(7), z.literal(14), z.literal(30), z.literal(90)])
        .optional()
        .describe('janela em dias; padrão 30'),
    },
    run: async (args) => igInsights(args, clientOpts(deps)),
  }
}

function igPostsDef(deps) {
  return {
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
    run: async (args) => igPosts(args, clientOpts(deps)),
  }
}

function igMediaDef(deps) {
  return {
    name: 'ig_media',
    description:
      'Ficha de um post/reel do Instagram com estatísticas (curtidas, comentários, views do reel, slides do carrossel). URL /p/ /reel(s)/ /tv/ ou shortcode.',
    schema: {
      url: z.string().describe('URL instagram.com/p|/reel(s)|/tv/ ou shortcode'),
    },
    run: async (args) => igMedia(args, clientOpts(deps)),
  }
}

function igImageDef(deps) {
  return {
    name: 'ig_image',
    description:
      'Sobe uma foto jpeg/png para um post do feed. path é arquivo local. Só use quando o usuário pedir para publicar ou subir foto.',
    schema: {
      path: z.string().describe('caminho local da imagem jpeg ou png'),
    },
    run: async (args) => igImage(args, clientOpts(deps)),
  }
}

function igVideoDef(deps) {
  return {
    name: 'ig_video',
    description:
      'Sobe um reel mp4 (capa jpeg opcional; sem capa o ffmpeg tira o 1º frame 1080×1920 yuvj420p). Só use quando o usuário pedir para publicar ou subir reel.',
    schema: {
      path: z.string().describe('caminho local do vídeo mp4'),
      cover: z.string().optional().describe('caminho local da capa jpeg'),
    },
    run: async (args) => igVideo(args, clientOpts(deps)),
  }
}

function positiveInt(describe) {
  return z.number().int().positive().optional().describe(describe)
}

function igPublishSchema() {
  return {
    uploadId: z.string().describe('upload_id devolvido por ig_image ou ig_video'),
    caption: z.string().optional().describe('legenda do post'),
    disableComments: z.boolean().optional().describe('desliga comentários; padrão false'),
    productType: z
      .enum(['feed', 'clips'])
      .optional()
      .describe('feed para foto, clips para reel; padrão feed'),
    pollAttempts: positiveInt('tentativas de configure_to_clips; padrão 24'),
    pollMs: positiveInt('espera entre tentativas em ms; padrão 7000'),
  }
}

function igPublishDef(deps) {
  return {
    name: 'ig_publish',
    description:
      'Publica um jpeg (ig_image) ou um reel (ig_video + productType clips). Só use quando o usuário pedir para publicar. Reel: se pending, não republicar o mesmo uploadId — use ig_posts. Tool timeout 180s.',
    schema: igPublishSchema(),
    run: async (args) => igPublish(args, clientOpts(deps)),
  }
}

function igProfileEditDef(deps) {
  return {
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
    run: async (args) => igProfileEdit(args, clientOpts(deps)),
  }
}

function igProfilePicDef(deps) {
  return {
    name: 'ig_profile_pic',
    description:
      'Troca a foto de perfil da conta logada (jpeg/png local). Só use quando o usuário pedir para trocar a foto de perfil.',
    schema: {
      path: z.string().describe('caminho local da imagem jpeg ou png'),
    },
    run: async (args) => igProfilePic(args, clientOpts(deps)),
  }
}

/** MCP tool list for the instagram stdio server.
 * @example buildTools({ fetchImpl, configPath, env: {} })
 */
export function buildTools(deps = {}) {
  return [
    igMeDef(deps),
    igAccountsDef(deps),
    igSwitchDef(deps),
    igConvertDef(deps),
    igInsightsDef(deps),
    igPostsDef(deps),
    igMediaDef(deps),
    igImageDef(deps),
    igVideoDef(deps),
    igPublishDef(deps),
    igProfileEditDef(deps),
    igProfilePicDef(deps),
  ]
}
