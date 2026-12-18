/**
 * Configuração das páginas do Livro Interativo — Festival Expressar
 *
 * COMO ADICIONAR AS ARTES FINAIS:
 * 1. Salve as imagens na pasta `public/artes/` (ex.: capa.jpg, pagina-01.png, ...).
 * 2. Em cada página abaixo, preencha o campo `image: '/artes/nome-da-arte.jpg'`.
 * 3. Você pode adicionar ou remover páginas livremente (o livro organiza em pares automaticamente).
 * 4. Para manter pontos clicáveis por cima da arte, ajuste `x` e `y` (em porcentagem 0–100) em `hotspots`.
 */

export const BOOK_CONFIG = {
  /**
   * Proporção largura / altura de UMA página (ex.: 0.725 ≈ formato editorial A4/livro de arte).
   * Quando você enviar as artes, ajustaremos exatamente para as dimensões originais!
   */
  pageAspectRatio: 0.725,
};

export const PAGES = [
  // Página 0 — CAPA (Frente da Folha 1)
  {
    id: 'capa',
    type: 'cover',
    section: 'Capa',
    title: 'Edição Oficial',
    theme: 'cover',
    // image: '/artes/capa.jpg',
    placeholder: {
      kicker: 'Edição Especial Interativa',
      title: 'Festival<br>Expressar',
      subtitle: 'Um livro vivo de arte, encontro, música e expressão cultural.',
      emblem: 'Arte • Voz • Movimento',
      footer: 'Capa Oficial',
    },
  },

  // Página 1 — GUARDA / MANIFESTO (Verso da Capa)
  {
    id: 'manifesto',
    type: 'editorial',
    section: 'Abertura',
    title: 'Manifesto',
    theme: 'endpaper',
    folioTone: 'dark',
    // image: '/artes/pagina-01.jpg',
    placeholder: {
      kicker: 'Abertura',
      heading: 'Expressar é ocupar o mundo com sentido.',
      lead: 'Esta página funciona como a guarda interna do livro. Assim que você enviar as artes oficiais, ela poderá exibir sua ilustração de abertura, dedicatória ou manifesto visual.',
      quote: '“Cada traço, som e gesto encontra morada nestas páginas.”',
      footer: 'Festival Expressar',
    },
  },

  // Página 2 — SOBRE O FESTIVAL (Página Direita do 1º Spread)
  {
    id: 'sobre',
    type: 'art',
    section: 'Capítulo I',
    title: 'A Essência',
    theme: 'art-slot',
    folioTone: 'light',
    // image: '/artes/pagina-02.jpg',
    placeholder: {
      kicker: 'Capítulo I • Arte em Destaque',
      heading: 'A Identidade do Festival',
      artSlot: {
        tag: 'Espaço da Arte 01',
        title: 'Ilustração / Arte Principal',
        hint: 'Envie sua arte e ela ocupará 100% desta página com iluminação realista de papel.',
      },
      footer: 'Clique no ponto interativo para testar',
    },
    hotspots: [
      {
        x: 68,
        y: 34,
        label: 'Sobre esta arte',
        tag: 'Ponto Interativo',
        title: 'Detalhes interativos sobre a arte',
        description:
          'Você pode posicionar pontos interativos como este em qualquer lugar das suas artes para revelar histórias, fichas técnicas, áudios, vídeos ou links do Festival Expressar.',
        chips: ['Totalmente personalizável', 'Funciona sobre qualquer arte'],
      },
    ],
  },

  // Página 3 — PROGRAMAÇÃO (Página Esquerda do 2º Spread)
  {
    id: 'programacao',
    type: 'editorial',
    section: 'Capítulo II',
    title: 'Experiências',
    theme: 'cream',
    folioTone: 'dark',
    // image: '/artes/pagina-03.jpg',
    placeholder: {
      kicker: 'Capítulo II • Vivências',
      heading: 'Palcos, Oficinas & Encontros',
      lead: 'Um panorama pensado para guiar o público pelos momentos mais marcantes do festival. Este espaço também pode receber uma arte completa em página inteira.',
      items: [
        { name: 'Palco Expressar', meta: 'Música & Performances' },
        { name: 'Ateliê Aberto', meta: 'Artes Visuais & Oficinas' },
        { name: 'Roda de Conversa', meta: 'Cultura & Criatividade' },
        { name: 'Mostra Interativa', meta: 'Instalações & Projeções' },
      ],
      footer: 'Programação ilustrativa',
    },
  },

  // Página 4 — ARTE DUPLA / PALCO (Página Direita do 2º Spread)
  {
    id: 'palcos-arte',
    type: 'art',
    section: 'Capítulo II',
    title: 'Cenários',
    theme: 'art-slot',
    folioTone: 'light',
    // image: '/artes/pagina-04.jpg',
    placeholder: {
      kicker: 'Capítulo II • Galeria Visual',
      heading: 'Cenários & Atmosfera',
      artSlot: {
        tag: 'Espaço da Arte 02',
        title: 'Arte de Palcos ou Mapa Ilustrado',
        hint: 'Perfeito para artes vibrantes com pontos clicáveis em cada área do festival.',
      },
      footer: 'Toque nos marcadores',
    },
    hotspots: [
      {
        x: 34,
        y: 35,
        label: 'Palco Principal',
        tag: 'Experiência',
        title: 'Palco Principal',
        description:
          'Espaço dedicado às apresentações centrais. Podemos incluir horários, descrição dos artistas ou até um trecho de áudio/playlist aqui.',
        chips: ['Música', 'Performance'],
      },
      {
        x: 68,
        y: 78,
        label: 'Ateliê',
        tag: 'Oficina',
        title: 'Ateliê de Expressão',
        description:
          'Área interativa voltada para criação coletiva, artes gráficas e encontros com artistas convidados.',
        chips: ['Criação Coletiva', 'Artes Visuais'],
      },
    ],
  },

  // Página 5 — GALERIA ESQUERDA (Página Esquerda do 3º Spread)
  {
    id: 'galeria-1',
    type: 'art',
    section: 'Capítulo III',
    title: 'Galeria I',
    theme: 'art-slot',
    folioTone: 'light',
    // image: '/artes/pagina-05.jpg',
    placeholder: {
      kicker: 'Capítulo III • Galeria',
      heading: 'Cores em Movimento',
      artSlot: {
        tag: 'Espaço da Arte 03',
        title: 'Página Dupla (Lado Esquerdo)',
        hint: 'Também suportamos artes panorâmicas divididas perfeitamente entre esquerda e direita.',
      },
      footer: 'Experimente o botão Zoom no topo',
    },
  },

  // Página 6 — GALERIA DIREITA (Página Direita do 3º Spread)
  {
    id: 'galeria-2',
    type: 'art',
    section: 'Capítulo III',
    title: 'Galeria II',
    theme: 'cream',
    folioTone: 'dark',
    // image: '/artes/pagina-06.jpg',
    placeholder: {
      kicker: 'Capítulo III • Galeria',
      heading: 'Detalhes que Inspiram',
      artSlot: {
        tag: 'Espaço da Arte 04',
        title: 'Página Dupla (Lado Direito)',
        hint: 'Com o modo Zoom (lupa), o visitante pode aproximar e explorar cada textura da arte.',
      },
      footer: 'Festival Expressar',
    },
    hotspots: [
      {
        x: 50,
        y: 77,
        label: 'Ver nota curatorial',
        tag: 'Curadoria',
        title: 'Nota Curatorial',
        description:
          'Cada página dupla pode combinar arte pura em alta resolução com camadas sutis de interação sob demanda, mantendo o visual limpo e editorial.',
        chips: ['Alta Resolução', 'Zoom Interativo'],
      },
    ],
  },

  // Página 7 — BASTIDORES (Página Esquerda do 4º Spread)
  {
    id: 'comunidade',
    type: 'editorial',
    section: 'Capítulo IV',
    title: 'Comunidade',
    theme: 'cream',
    folioTone: 'dark',
    // image: '/artes/pagina-07.jpg',
    placeholder: {
      kicker: 'Capítulo IV • Pessoas',
      heading: 'Quem Faz Acontecer',
      lead: 'Artistas, educadores, produtores e o público que dá alma ao Festival Expressar. Quando suas artes chegarem, podemos adaptar quantas páginas você precisar.',
      quote: '“A arte acontece no encontro entre quem cria e quem sente.”',
      footer: 'Base pronta para expansão',
    },
  },

  // Página 8 — CRÉDITOS / GUARDA FINAL (Página Direita do 4º Spread)
  {
    id: 'creditos',
    type: 'editorial',
    section: 'Encerramento',
    title: 'Créditos',
    theme: 'endpaper',
    folioTone: 'dark',
    // image: '/artes/pagina-08.jpg',
    placeholder: {
      kicker: 'Encerramento',
      heading: 'Realização & Créditos',
      lead: 'Espaço reservado para ficha técnica, apoiadores, parceiros e agradecimentos oficiais do Festival Expressar.',
      items: [
        { name: 'Direção & Curadoria', meta: 'Festival Expressar' },
        { name: 'Artes & Identidade', meta: 'Aguardando envio' },
        { name: 'Experiência Digital', meta: 'Livro Interativo Web' },
      ],
      footer: 'Guarda final',
    },
  },

  // Página 9 — CONTRACAPA (Verso da Última Folha)
  {
    id: 'contracapa',
    type: 'back-cover',
    section: 'Contracapa',
    title: 'Fim da Edição',
    theme: 'back',
    // image: '/artes/contracapa.jpg',
    placeholder: {
      kicker: 'Festival Expressar',
      quote: '“Obrigado por folhear esta história com a gente.”',
      lead: 'Envie as artes do livro para transformarmos esta base na edição oficial completa do Festival Expressar.',
      footer: 'Contracapa',
    },
  },
];
