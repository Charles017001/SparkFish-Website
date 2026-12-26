import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Chess } from 'chess.js';
import {
  Download,
  ExternalLink,
  X,
  ArrowRight,
  RefreshCw,
  Mail,
  Search,
  Cpu,
} from 'lucide-react';
import { CrayonDownloadButton } from './CrayonDownloadButton';

export type AppLang = 'en' | 'zh' | 'fr';

interface OverviewSectionProps {
  lang: AppLang;
  latestVersionTag: string;
  latestReleaseName: string;
  activeSlideId?: string;
  onScrollToDownload: () => void;
  onOpenCloudPlay: () => void;
  onOpenAnalysis: () => void;
  onOpenHistory: () => void;
  onOpenPuzzles: () => void;
  hasLichessLinked?: boolean;
}

interface DevNewsItem {
  id: string;
  dateZh: string;
  dateEn: string;
  dateFr: string;
  tagZh: string;
  tagEn: string;
  tagFr: string;
  titleZh: string;
  titleEn: string;
  titleFr: string;
  headlineZh: string;
  headlineEn: string;
  headlineFr: string;
  introZh: string;
  introEn: string;
  introFr: string;
  sectionsZh: {
    heading?: string;
    paragraphs: string[];
  }[];
  sectionsEn: {
    heading?: string;
    paragraphs: string[];
  }[];
  sectionsFr: {
    heading?: string;
    paragraphs: string[];
  }[];
  imageUrl?: string;
  imageAltZh?: string;
  imageAltEn?: string;
  imageAltFr?: string;
}

const DEV_NEWS_ITEMS: DevNewsItem[] = [
  {
    id: 'sparkfish-4-1-261123-beats-komodo-14-1',
    dateZh: '2026-11-23',
    dateEn: '2026-11-23',
    dateFr: '2026-11-23',
    tagZh: 'SPRT 实测 · 击败 Komodo 14.1',
    tagEn: 'SPRT Match · Defeats Komodo 14.1',
    tagFr: 'Match SPRT · Bat Komodo 14.1',
    titleZh: 'SparkFish 4.1.261123 击败 Komodo 14.1',
    titleEn: 'SparkFish 4.1.261123 Defeats Komodo 14.1',
    titleFr: 'SparkFish 4.1.261123 bat Komodo 14.1',
    headlineZh:
      'SparkFish 4.1.261123 在 450 局 SPRT 对抗测试中以 +54.5 Elo 优势击败 Komodo 14.1（H1 Accepted）',
    headlineEn:
      'SparkFish 4.1.261123 Defeats Komodo 14.1 by +54.5 Elo Over 450 SPRT Games (H1 Accepted)',
    headlineFr:
      'SparkFish 4.1.261123 bat Komodo 14.1 de +54,5 Elo sur 450 parties SPRT (H1 Accepted)',
    introZh:
      '测试配置：AMD Ryzen 5 7435H /Rtx 4050 Laptop GPU\n引擎设定：1 Thread/64MB hash/book:8moves_v3.pgn/ponder off/TC=40+0.4',
    introEn:
      'Test Hardware: AMD Ryzen 5 7435H / RTX 4050 Laptop GPU\nEngine Settings: 1 Thread / 64MB Hash / book: 8moves_v3.pgn / Ponder Off / TC=40+0.4',
    introFr:
      'Matériel de test : AMD Ryzen 5 7435H / RTX 4050 Laptop GPU\nParamètres : 1 Thread / 64 Mo Hash / livre : 8moves_v3.pgn / Ponder désactivé / Cadence = 40+0.4',
    sectionsZh: [
      {
        heading: 'SPRT测试结果',
        paragraphs: [
          'Score of SparkFish 4.1 l1 vs Komodo 14.1: 176 - 106 - 168 [0.578] 450\n... SparkFish 4.1 l1 playing White: 152 - 14 - 59 [0.807] 225\n... SparkFish 4.1 l1 playing Black: 24 - 92 - 109 [0.349] 225\n... White vs Black: 244 - 38 - 168 [0.729] 450\nElo difference: 54.5 +/- 25.5, LOS: 100.0 %, DrawRatio: 37.3 %\nSPRT: llr 2.97 (100.8%), lbound -2.94, ubound 2.94 - H1 was accepted',
        ],
      },
    ],
    sectionsEn: [
      {
        heading: 'SPRT Test Results',
        paragraphs: [
          'Score of SparkFish 4.1 l1 vs Komodo 14.1: 176 - 106 - 168 [0.578] 450\n... SparkFish 4.1 l1 playing White: 152 - 14 - 59 [0.807] 225\n... SparkFish 4.1 l1 playing Black: 24 - 92 - 109 [0.349] 225\n... White vs Black: 244 - 38 - 168 [0.729] 450\nElo difference: 54.5 +/- 25.5, LOS: 100.0 %, DrawRatio: 37.3 %\nSPRT: llr 2.97 (100.8%), lbound -2.94, ubound 2.94 - H1 was accepted',
        ],
      },
    ],
    sectionsFr: [
      {
        heading: 'Résultats du test SPRT',
        paragraphs: [
          'Score of SparkFish 4.1 l1 vs Komodo 14.1: 176 - 106 - 168 [0.578] 450\n... SparkFish 4.1 l1 playing White: 152 - 14 - 59 [0.807] 225\n... SparkFish 4.1 l1 playing Black: 24 - 92 - 109 [0.349] 225\n... White vs Black: 244 - 38 - 168 [0.729] 450\nElo difference: 54.5 +/- 25.5, LOS: 100.0 %, DrawRatio: 37.3 %\nSPRT: llr 2.97 (100.8%), lbound -2.94, ubound 2.94 - H1 was accepted',
        ],
      },
    ],
    imageUrl: `${import.meta.env.BASE_URL}assets/2b05b84a2b3772356ff87918a7eecb5c_720_1f622eb8.jpg`,
    imageAltZh:
      'SparkFish 4.1 vs Komodo 14 胜平负战绩对比图 (176胜 106负 168平)',
    imageAltEn:
      'SparkFish 4.1 vs Komodo 14 Match Scoreboard (176 Win, 106 Loss, 168 Draw)',
    imageAltFr:
      'Tableau des scores SparkFish 4.1 vs Komodo 14 (176 victoires, 106 défaites, 168 nulles)',
  },
  {
    id: 'sparkfish-4-0-release-announcement-20261126',
    dateZh: '2026-11-19',
    dateEn: '2026-11-19',
    dateFr: '2026-11-19',
    tagZh: '正式发布预告 · 4.0',
    tagEn: 'Official Release Preview · 4.0',
    tagFr: 'Aperçu de sortie · 4.0',
    titleZh: 'Sparkfish 4.0定于11月26日发布！',
    titleEn: 'SparkFish 4.0 Official Release Scheduled for November 26!',
    titleFr: 'Sortie officielle de SparkFish 4.0 prévue le 26 novembre !',
    headlineZh:
      '正式发布预告：SparkFish 4.0 将于 11 月 26 日正式发布：全新 K32H3 网络，Lichess 突破 2870',
    headlineEn:
      'Official Release Preview: SparkFish 4.0 Launches November 26 — Brand-New K32H3 Network, Breaking 2870 on Lichess',
    headlineFr:
      'Aperçu officiel : SparkFish 4.0 sort le 26 novembre — Nouveau réseau K32H3 et plus de 2870 Elo sur Lichess',
    introZh:
      '经过长时间的高强度训练、调优与实战压测， SparkFish 4.0 正式版 将于 2026 年 11 月 26 日正式发布！',
    introEn:
      'Following an extended period of intensive training, tuning, and live stress testing, SparkFish 4.0 Official Release will launch on November 26, 2026!',
    introFr:
      "Après une longue période d'entraînement intensif, de réglage fin et de tests en conditions réelles, la version officielle SparkFish 4.0 sortira le 26 novembre 2026 !",
    sectionsZh: [
      {
        heading: '4.0 改动日志浏览',
        paragraphs: [
          '全新 K32H3 NNUE 神经网络：特征输入从上一代的 45,056 维升级为 96 桶水平镜像 K32H3（67,584 维，1024 隐层、4 组 LayerStack 输出分支），基于 20 亿+ 独特局面训练 120 轮，搭配swa进行权重平衡。残局判断与中局控制力大幅跃升。',
          '单文件开箱即用：Windows 版本已将 SparkfishV4.nnue 权重直接内嵌至可执行文件内部，下载即用，无需手动配置外部权重。',
          '搜索与功能打磨：修复Style与Contempt功能： Normal / Aggressive / Solid 三种棋风预设现已可以正常运作。(11150321002)\nPonder模式下辅助线程提前退出计算的问题已得到解决。(11150321001)',
        ],
      },
      {
        heading: '实测战绩',
        paragraphs: [
          '对比 SparkFish 3.2.1：SPRT 实测 46 胜 - 7 负 - 59 平（+126.3 ± 43.7 Elo，LOS 100.0%）；',
          'Lichess 实战：官方 Bot SparkchessEngine 在线长时间测试后，战绩已达到 Blitz 2824 / Rapid 2877 / Bullet 2740。',
          '还有更多改动日志，详细请见发布后日志。',
        ],
      },
    ],
    sectionsEn: [
      {
        heading: '4.0 Changelog Highlights',
        paragraphs: [
          'Brand-New K32H3 NNUE Neural Network: Upgrades feature inputs from the previous 45,056 dimensions to 96-bucket horizontally mirrored K32H3 (67,584 dimensions, 1024 hidden layer, 4 LayerStack output branches), trained for 120 epochs on 2B+ unique positions with SWA weight averaging. Endgame evaluation and middlegame control see a massive leap.',
          'Single-File Out-of-the-Box: The Windows build embeds SparkfishV4.nnue weights directly inside the executable—download and play immediately with no manual external weight configuration required.',
          'Search & Feature Refinements: Fixed Style and Contempt functionality—Normal / Aggressive / Solid play-style presets now work properly. (11150321002)\nResolved an issue where helper threads exited early during Ponder mode calculations. (11150321001)',
        ],
      },
      {
        heading: 'Benchmark & Live Results',
        paragraphs: [
          'vs. SparkFish 3.2.1: SPRT scored 46W - 7L - 59D (+126.3 ± 43.7 Elo, LOS 100.0%);',
          'Lichess Live Play: After extended online testing, official bot SparkchessEngine has reached Blitz 2824 / Rapid 2877 / Bullet 2740.',
          'More changelog details will be available in the full release notes upon launch.',
        ],
      },
    ],
    sectionsFr: [
      {
        heading: 'Points forts de la version 4.0',
        paragraphs: [
          "Tout nouveau réseau NNUE K32H3 : les caractéristiques d'entrée passent de 45 056 dimensions à un réseau K32H3 à 96 buckets en symétrie horizontale (67 584 dimensions, couche cachée de 1024 neurones, 4 branches LayerStack), entraîné sur plus de 2 milliards de positions uniques pendant 120 époques avec moyenne de poids SWA. L'évaluation des finales et le contrôle du milieu de jeu progressent nettement.",
          "Exécutable autonome prêt à l'emploi : la version Windows intègre directement le fichier SparkfishV4.nnue dans le binaire, sans configuration manuelle externe.",
          'Améliorations de recherche et fonctionnalités : correction des options Style et Contempt — les préréglages Normal / Aggressive / Solid fonctionnent désormais pleinement (11150321002).\nRésolution du problème de sortie prématurée des threads auxiliaires en mode Ponder (11150321001).',
        ],
      },
      {
        heading: 'Benchmarks et résultats en direct',
        paragraphs: [
          'Face à SparkFish 3.2.1 : score SPRT de 46V - 7D - 59N (+126,3 ± 43,7 Elo, LOS 100,0 %) ;',
          'Parties en direct sur Lichess : après de longs tests en ligne, le bot officiel SparkchessEngine atteint 2824 en Blitz, 2877 en Rapide et 2740 en Bullet.',
          'Davantage de détails seront publiés dans les notes de version complètes lors du lancement.',
        ],
      },
    ],
  },
  {
    id: 'sparkfish-development-journey-1-0-to-4-0',
    dateZh: '2026-11-20',
    dateEn: '2026-11-20',
    dateFr: '2026-11-20',
    tagZh: '开发纪实 · 1.0 - 4.0',
    tagEn: 'Developer Chronicle · 1.0 - 4.0',
    tagFr: 'Chronique du développeur · 1.0 - 4.0',
    titleZh: 'SparkFish的开发历程（1.0-4.0）',
    titleEn: 'The Development Journey of SparkFish (1.0–4.0)',
    titleFr: 'Le parcours de développement de SparkFish (1.0–4.0)',
    headlineZh:
      'SparkFish 的开发历程（1.0–4.0）：从 1600 分陪练设想到全新自研 NNUE 国际象棋引擎的诞生',
    headlineEn:
      'The Development Journey of SparkFish (1.0–4.0): From a 1600-Elo Sparring Idea to a Ground-Up Original NNUE Chess Engine',
    headlineFr:
      "Le parcours de SparkFish (1.0–4.0) : d'une idée de partenaire à 1600 Elo à un moteur d'échecs NNUE conçu de zéro",
    introZh:
      '在今年中秋节期间，我放假在家，没有携带电脑。经常感到无聊，不知用什么来娱乐，我突然想起我在高中那时最爱玩的国际象棋。那时我身边并没有一起下棋的好友，而为了重新建立我的国际象棋水平，我当时计划使用强大的ai帮助我做一个极其简单的，水平仅有1600-1700分的象棋引擎作为陪练。',
    introEn:
      'During this year’s Mid-Autumn Festival holiday, I was at home without my computer. Often feeling bored and unsure how to pass the time, I suddenly remembered chess—my favorite game back in high school. With no friends around to play against, and hoping to rebuild my own chess skills, I planned to use powerful AI tools to help create an extremely simple chess engine rated around 1600–1700 Elo as a personal sparring partner.',
    introFr:
      "Pendant les vacances de la fête de la Mi-Automne cette année, j'étais chez moi sans mon ordinateur. En cherchant comment passer le temps, je me suis souvenu des échecs, mon jeu préféré au lycée. Sans amis à proximité pour jouer et souhaitant retrouver mon niveau, j'ai imaginé créer un moteur d'échecs tout simple autour de 1600–1700 Elo comme partenaire d'entraînement.",
    sectionsZh: [
      {
        heading: '1.0 到 1.3：初心萌芽与 Lichess Bot 的初次实战',
        paragraphs: [
          '在今年中秋节期间，我放假在家，没有携带电脑。经常感到无聊，不知用什么来娱乐，我突然想起我在高中那时最爱玩的国际象棋。那时我身边并没有一起下棋的好友，而为了重新建立我的国际象棋水平，我当时计划使用强大的ai帮助我做一个极其简单的，水平仅有1600-1700分的象棋引擎作为陪练。而我当时就立刻使用Gemini当时还正在内测的Task功能，也就是（Spark beta），使用它构建了我的第一个国际象棋引擎版本，我当时称呼他为Sparkchess。而由于移动端缺少编译uci象棋的资源，我在回到学校后，开始着手使用msvc来构建我的第一个国际象棋引擎版本。就这样，Sparkchess 1.0诞生。这只是一个具有极其基础uci功能，以及简单的nnue和classical，hybrid评估的版本。他除了能够在uci上正常使用以外，在水平，以及个性化选项上没有任何特点。就在这个时候，我接触到了Lichess bot项目。这是免费国际象棋平台Lichess针对国际象棋引擎开发者推出的Bot账号功能，它允许开发者注册一个专门的机器人账号，用于引擎对战和测试。我被这个项目吸引，并且第一次萌生了开发一个国际象棋引擎的计划。',
          '而对于刚刚决定开始开发的我来说，如何着手针对引擎进行开发是最大的问题。我开始尝试为其添加更完整的搜索功能，添加基础的剪枝功能，并且学习NNUE有关知识。就这样摸索了10天，我在为其添加了一些剪枝功能和优化了一些时间管理的问题后，我注册了lichess bot账号，并在github上发布了Sparkchess 1.3的pre-release。sparkfish开始进入lichess 平台实战。我开始实时观战sparkchess的对局，就这样观察了2-3天，我总结了近50把对局，发现sparkfish在classical评估时更加精确，nnue则非常混乱，有时更是在瞎走。而我当时了解到nnue是目前顶级引擎都在使用的一种评估方式，我开始着手改进引擎的nnue部分。并且学习如何训练NNUE。当时我使用的nnue是极其小的512维Halfkp架构，大小仅5mb左右，没有王桶。我自己甚至都不知道如何训练他。于是我使用ai在引擎的终端构建了一个训练命令，让引擎自对弈x局，然后基于生成的局面进行训练。那时我仅仅使用了ai自对弈3000局，然后也没有经过数据清洗，没有剔除非安静局面，可想而知，花费的训练时间没有任何成果。',
        ],
      },
      {
        heading: '1.4 的转折点：回归 HCE、Texel 调优与 Cutechess-cli SPRT',
        paragraphs: [
          '在nnue训练中屡次碰壁后，我开始着手恢复到hce的开发中。我发现hce从理解上比nnue要更优一些，于是我从1.3版本中先移除了nnue的部分，转头开始专注于hce的开发。我在chess programming中了解到HCE可用的两种调优：SPSA以及Texel。然后经过更近一步的了解我发现了可以使用Quiet labeled.epd数据集来进行TEXEL调优以拟合HCE中的子力参数。在经过了一段时间的更改后，我将texel调优命令合并进了引擎的终端中，并且使用epd数据集对其进行了调优。而这时我开始着手搜索如何判断引擎棋力是否增长。在1.0和1.3版本中我都是使用gui界面直接让两个引擎对打，来确认他们是否有提升。而现在这个不严谨的方法彻底被我丢进了垃圾桶，因为我发现了更具有说服力的Cutechess-cli提供的SPRT。他通过让新旧引擎互相对战数百乃至上千局给出elo\'提升的大致范围，且提供了H1-accepted来明确表示新引擎是否真的比旧引擎强。而做完一切测试我非常惊喜的发现经过texel调优的版本强于1.3接近100elo。我非常高兴，并立即发布了sparkchess1.4（1.4.1）版本。',
        ],
      },
      {
        heading: '2.0 的迷茫期：瓶颈与短暂的妥协',
        paragraphs: [
          '而这也成为了我的引擎的转折点。在那之后，我开始进入瓶颈期，非常难找到继续提升引擎水平的方法。我三天两头在NNUE和HCE中寻找改进的点，但是由于我知识上的不足，我在当时没法做到更多。我开始在每天几乎付出10小时尝试修改并取得提升而最终没有任何结果的状态中失去自信心。又过了半个月，我开始退而求其次，直接开始使用Stockfish，也就是世界上最强大的开源国际象棋引擎的11版本，也就是纯HCE的最终版本的源代码，着手开发我的sparkfish2.0 。我必须承认，那段时间是我开发过程中最急功近利的阶段，我太过于追求项目的改进成果。我仅仅只是使用ai，为sf11的终端添加了个texeltune的命令支持，然后用epd调优了一次，就直接发布了2.0HCE，顺手把我的github项目改名为了Sparkchess-a fork of stockfish.我开始慢慢接受我的个人能力，并认为我自己只能做人家的开源引擎的分支，没有那个能力去开发自己的国际象棋引擎。',
        ],
      },
      {
        heading: '3.0 到 4.0：推倒重来、纯自研 NNUE 重生与感恩节之约',
        paragraphs: [
          '就这样时间又来到了11月。我盯着每天lichess bot上的连胜战绩，我没有感到高兴，我心里也没有任何成就感。而我也终于下定决心，不，我必须要做一个属于我自己的国际象棋引擎，我能，也必须做到！我一定要回到我原来的路。于是，我立刻着手，删除了sparkchess2.0系列的所有版本release，删除了仓库里所有基于sf11的源代码，决定从零开始重新编写一个纯正属于我自己的、仅包含6个核心源文件的纯NNUE架构引擎。',
          '我开始深入钻研现代NNUE架构与训练管线，采用HalfKAv2（512维）架构，并使用nnue-pytorch配合大规模高质量数据集进行真正的神经网络训练。当第一版完全由我自己架构并训练的纯NNUE引擎在SPRT测试中展现出质的飞跃时，那种久违的成就感终于回来了。我接连发布了3.0、3.1以及3.2.1版本，为引擎设计了全新的专属图标，正式将项目更名为SparkFish，并同步搭建上线了SparkFish.ai.studio官方网站。',
          '如今，搭载全新96桶水平镜像K32H3网络架构的SparkFish 4.0已经完成内测压测，Lichess实战等级分突破2870，并定于11月26日感恩节正式发布。从最初中秋假期设想的1600分简单陪练，到如今拥有独立架构与完整生态的高水平引擎，SparkFish的每一步都见证着热爱与坚持。感谢每一位关注、测试与支持SparkFish的朋友！',
        ],
      },
    ],
    sectionsEn: [
      {
        heading: '1.0 to 1.3: First Spark & Entering the Lichess Bot Arena',
        paragraphs: [
          'During this year’s Mid-Autumn Festival holiday, I was at home without my computer. Feeling bored, I remembered chess—my favorite game in high school. With no friends nearby to play with, I planned to use AI to help build a simple 1600–1700 Elo engine as a sparring partner. Using Gemini’s internal Task feature (Spark beta), I built the very first prototype, then called Sparkchess. After returning to school, I compiled it with MSVC and released Sparkchess 1.0—a rudimentary UCI engine with basic NNUE, classical, and hybrid evaluation. Around that time, I discovered the Lichess Bot project, which inspired me to truly develop a competitive chess engine of my own.',
          'Over the next 10 days, I added fuller search capabilities, basic pruning, and time-management fixes, registered a Lichess Bot account, and published the Sparkchess 1.3 pre-release on GitHub. Watching nearly 50 live games over 2–3 days, I noticed classical evaluation played far more accurately while NNUE was erratic. At the time, my NNUE was a tiny 5MB 512-dim HalfKP network without king buckets, and I tried training it via an in-terminal self-play command on just 3,000 unfiltered games without removing noisy non-quiet positions—yielding zero improvement.',
        ],
      },
      {
        heading:
          'The 1.4 Turning Point: Returning to HCE, Texel Tuning & Cutechess-cli SPRT',
        paragraphs: [
          'After hitting walls with NNUE training, I removed NNUE from 1.3 and focused strictly on HCE (Hand-Crafted Evaluation). Studying the Chess Programming Wiki, I learned about SPSA and Texel tuning, integrating a Texel tuning command into the engine terminal to fit piece-value parameters against the Quiet-labeled.epd dataset. At the same time, I replaced ad-hoc GUI matches with rigorous Cutechess-cli SPRT testing across hundreds of games until reaching H1-accepted. To my delight, the Texel-tuned build beat 1.3 by nearly 100 Elo, leading immediately to the release of Sparkchess 1.4 (1.4.1).',
        ],
      },
      {
        heading: 'The 2.0 Bottleneck: Frustration & Temporary Compromise',
        paragraphs: [
          'Following 1.4, I hit a severe bottleneck. Spending nearly 10 hours a day experimenting without Elo gains eroded my confidence. Half a month later, chasing quick results, I took Stockfish 11 (the final pure-HCE Stockfish release), added a terminal texeltune command, tuned it once on an EPD set, and released it as 2.0 HCE while renaming the repository "Sparkchess - a fork of Stockfish". At that point, I nearly resigned myself to thinking I could only ever maintain a fork rather than build my own engine.',
        ],
      },
      {
        heading:
          '3.0 to 4.0: Starting Over from Scratch, Pure Original NNUE & The Nov 26 Release',
        paragraphs: [
          'When November arrived, staring at winning streaks on the Lichess Bot brought me zero pride or fulfillment. I finally made up my mind: I must build a chess engine that is truly my own! I immediately deleted every 2.0 release and purged the SF11 codebase from the repository, rewriting a clean, original 6-file pure NNUE engine from the ground up.',
          'Diving deep into modern NNUE pipelines, I implemented a HalfKAv2 (512-dim) architecture trained properly via nnue-pytorch on large-scale datasets. Releasing 3.0, 3.1, and 3.2.1 in rapid succession, I created the official engine icon, rebranded the project to SparkFish, and launched the official SparkFish.ai.studio website.',
          'Today, SparkFish 4.0—powered by the brand-new 96-bucket horizontally mirrored K32H3 architecture and breaking 2870 on Lichess—is set for its official Thanksgiving release on November 26. Thank you to everyone who has watched, tested, and supported SparkFish along the way!',
        ],
      },
    ],
    sectionsFr: [
      {
        heading: "1.0 à 1.3 : Première étincelle et débuts sur l'arène Lichess Bot",
        paragraphs: [
          "Pendant les vacances de la Mi-Automne, sans ordinateur à portée de main, j'ai eu envie de créer un petit moteur d'échecs à 1600–1700 Elo pour m'entraîner. De retour à l'école, j'ai compilé le premier prototype avec MSVC pour publier Sparkchess 1.0, un moteur UCI rudimentaire doté d'une évaluation classique et NNUE basique. C'est à ce moment-là que j'ai découvert le programme Lichess Bot, qui m'a donné l'envie de développer un véritable moteur compétitif.",
          "En 10 jours, j'ai enrichi la recherche, ajouté des élagages de base et amélioré la gestion du temps, puis publié la préversion Sparkchess 1.3 sur GitHub. Après avoir observé près de 50 parties en direct, j'ai constaté que l'évaluation classique était bien plus fiable que mon petit réseau NNUE HalfKP de 5 Mo entraîné sur seulement 3 000 parties non filtrées.",
        ],
      },
      {
        heading: 'Le tournant 1.4 : Retour au HCE, réglage Texel et SPRT Cutechess-cli',
        paragraphs: [
          "Après plusieurs impasses sur le NNUE, je me suis recentré sur l'évaluation manuelle (HCE). En étudiant le Chess Programming Wiki, j'ai intégré le réglage Texel directement dans le moteur à partir du jeu de données Quiet-labeled.epd, et remplacé les matchs informels par des tests SPRT rigoureux via Cutechess-cli. La version réglée par Texel a battu la 1.3 de près de 100 Elo, donnant naissance à Sparkchess 1.4 (1.4.1).",
        ],
      },
      {
        heading: 'Le blocage 2.0 : Doutes et compromis temporaire',
        paragraphs: [
          "Après la 1.4, j'ai traversé un palier difficile malgré près de 10 heures de travail quotidien sans gain Elo. Par impatience, j'ai repris le code source de Stockfish 11 (dernière version purement HCE), ajouté une commande texeltune et publié une version 2.0 HCE en renommant le dépôt en fork de Stockfish. J'avais presque fini par croire que je ne pourrais pas bâtir mon propre moteur.",
        ],
      },
      {
        heading:
          '3.0 à 4.0 : Repartir de zéro, NNUE 100 % original et sortie du 26 novembre',
        paragraphs: [
          "En novembre, les séries de victoires sur Lichess ne m'apportaient aucune fierté. J'ai pris une décision radicale : supprimer toutes les versions 2.0 et tout le code dérivé de Stockfish 11, puis réécrire de zéro un moteur purement NNUE original et épuré en 6 fichiers sources.",
          "En approfondissant les pipelines NNUE modernes avec HalfKAv2 et nnue-pytorch sur de grands jeux de données, j'ai enchaîné les versions 3.0, 3.1 et 3.2.1, conçu le logo officiel, renommé le projet en SparkFish et lancé le site officiel.",
          "Aujourd'hui, SparkFish 4.0 — propulsé par la toute nouvelle architecture K32H3 à 96 buckets en symétrie horizontale et dépassant 2870 Elo sur Lichess — s'apprête à sortir officiellement le 26 novembre. Merci à tous ceux qui suivent, testent et soutiennent SparkFish !",
        ],
      },
    ],
  },
];

const ENGINE_ICON_PATH = `${import.meta.env.BASE_URL}assets/Logo.png`;
const GITHUB_REPO_URL =
  'https://github.com/Charles017001/SparkFish';

interface EnginePerfItem {
  games: number;
  rating: number;
  prog: number;
  prov?: boolean;
}

interface EngineAccountPerfs {
  bullet?: EnginePerfItem;
  blitz?: EnginePerfItem;
  rapid?: EnginePerfItem;
  classical?: EnginePerfItem;
}

interface EngineGamePlayerInfo {
  user?: {
    name: string;
    title?: string;
    id: string;
  };
  rating?: number;
  ratingDiff?: number;
  provisional?: boolean;
}

interface EngineLastGameData {
  id: string;
  rated: boolean;
  speed: string;
  status: string;
  winner?: 'white' | 'black';
  createdAt?: number;
  lastMoveAt?: number;
  lastFen?: string;
  fen?: string;
  moves?: string;
  players: {
    white: EngineGamePlayerInfo;
    black: EngineGamePlayerInfo;
  };
  opening?: {
    eco?: string;
    name?: string;
  };
  clock?: {
    initial: number;
    increment: number;
  };
}

interface LiveEvalState {
  text: string;
  tone: 'positive' | 'negative' | 'neutral';
  depth?: number;
  source: 'lichess-cloud' | 'cloud-fallback' | 'none';
}

interface EngineAccountSnapshot {
  username: string;
  displayName: string;
  profileUrl: string;
  perfs: EngineAccountPerfs;
  counts: {
    all: number;
    win: number;
    draw: number;
    loss: number;
  };
  isPlayingNow: boolean;
  playingUrl?: string;
  liveEval?: LiveEvalState | null;
  isLoadingEval?: boolean;
  lastGame: EngineLastGameData;
}

const INITIAL_NNUE_ACCOUNT: EngineAccountSnapshot = {
  username: 'SparkchessEngine',
  displayName: 'SparkFish-NNUE',
  profileUrl: 'https://lichess.org/@/SparkchessEngine/all',
  perfs: {
    rapid: { games: 46, rating: 2882, prog: 6 },
    blitz: { games: 454, rating: 2823, prog: 4 },
    bullet: { games: 326, rating: 2752, prog: 31 },
    classical: { games: 0, rating: 3000, prog: 0, prov: true },
  },
  counts: {
    all: 902,
    win: 539,
    draw: 223,
    loss: 140,
  },
  isPlayingNow: false,
  lastGame: {
    id: '2qOpJJXi',
    rated: true,
    speed: 'rapid',
    status: 'mate',
    winner: 'white',
    createdAt: 1795075854987,
    lastMoveAt: 1795077614035,
    players: {
      white: {
        user: { name: 'SparkchessEngine', title: 'BOT', id: 'sparkchessengine' },
        rating: 2876,
        ratingDiff: 6,
      },
      black: {
        user: { name: 'BretemaBot', title: 'BOT', id: 'bretemabot' },
        rating: 2701,
        ratingDiff: -3,
      },
    },
    opening: {
      eco: 'C42',
      name: "Petrov's Defense: Classical Attack, Staunton Variation",
    },
    clock: {
      initial: 180,
      increment: 10,
    },
  },
};

const INITIAL_HCE_ACCOUNT: EngineAccountSnapshot = {
  username: 'SparkFish-HCE',
  displayName: 'SparkFish-HCE',
  profileUrl: 'https://lichess.org/@/SparkFish-HCE',
  perfs: {
    blitz: { games: 1, rating: 3004, prog: 0, prov: true },
    rapid: { games: 0, rating: 3000, prog: 0, prov: true },
    bullet: { games: 0, rating: 3000, prog: 0, prov: true },
    classical: { games: 0, rating: 3000, prog: 0, prov: true },
  },
  counts: {
    all: 1,
    win: 1,
    draw: 0,
    loss: 0,
  },
  isPlayingNow: false,
  lastGame: {
    id: 'XisSU1u1',
    rated: true,
    speed: 'blitz',
    status: 'mate',
    winner: 'white',
    createdAt: 1795079549500,
    lastMoveAt: 1795079996058,
    players: {
      white: {
        user: { name: 'SparkFish-HCE', title: 'BOT', id: 'sparkfish-hce' },
        rating: 3000,
        ratingDiff: 4,
        provisional: true,
      },
      black: {
        user: { name: 'Athena-ChessBot', title: 'BOT', id: 'athena-chessbot' },
        rating: 2012,
        ratingDiff: -1,
      },
    },
    opening: {
      eco: 'E73',
      name: "King's Indian Defense: Semi-Averbakh System",
    },
    clock: {
      initial: 180,
      increment: 2,
    },
  },
};

function loadCachedLastGame(
  storageKey: string,
  fallback: EngineLastGameData
): EngineLastGameData {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id && parsed.players) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

const START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const EVAL_REFRESH_INTERVAL_MS = 59_000;

function isFullFen(value?: string): value is string {
  if (!value || typeof value !== 'string') return false;
  const parts = value.trim().split(/\s+/);
  return parts.length >= 4 && parts[0].includes('/');
}

function resolveFenFromOngoingGame(game: EngineLastGameData): string {
  if (isFullFen(game.lastFen)) {
    return game.lastFen.trim();
  }
  if (isFullFen(game.fen)) {
    return game.fen.trim();
  }
  if (game.moves && typeof game.moves === 'string' && game.moves.trim()) {
    try {
      const chess = new Chess();
      const tokens = game.moves.trim().split(/\s+/).filter(Boolean);
      for (const token of tokens) {
        if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(token)) {
          chess.move({
            from: token.slice(0, 2),
            to: token.slice(2, 4),
            promotion: token.length === 5 ? token[4].toLowerCase() : undefined,
          });
        } else {
          chess.move(token);
        }
      }
      return chess.fen();
    } catch {
      // Fallback to starting FEN if move parsing fails
    }
  }
  return START_FEN;
}

function formatEvalFromScore(
  cp?: number,
  mate?: number
): Pick<LiveEvalState, 'text' | 'tone'> {
  if (typeof mate === 'number' && Number.isFinite(mate) && mate !== 0) {
    return {
      text: mate > 0 ? `M${mate}` : `-M${Math.abs(mate)}`,
      tone: mate > 0 ? 'positive' : 'negative',
    };
  }
  if (typeof cp === 'number' && Number.isFinite(cp)) {
    const pawns = cp / 100;
    const text =
      Math.abs(pawns) < 0.005
        ? '0.00'
        : pawns > 0
        ? `+${pawns.toFixed(2)}`
        : pawns.toFixed(2);
    const tone: LiveEvalState['tone'] =
      cp > 15 ? 'positive' : cp < -15 ? 'negative' : 'neutral';
    return { text, tone };
  }
  return { text: '—', tone: 'neutral' };
}

async function fetchCloudEvalForFen(fen: string): Promise<LiveEvalState> {
  // 1. Primary: Official Lichess Cloud Eval (token-free public API)
  try {
    const res = await fetch(
      `https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (res.ok) {
      const data = await res.json();
      const pv = Array.isArray(data?.pvs) ? data.pvs[0] : null;
      if (pv && (typeof pv.cp === 'number' || typeof pv.mate === 'number')) {
        const formatted = formatEvalFromScore(pv.cp, pv.mate);
        return {
          ...formatted,
          depth: typeof data.depth === 'number' ? data.depth : undefined,
          source: 'lichess-cloud',
        };
      }
    }
  } catch {
    // Fall through to secondary cloud evaluator
  }

  // 2. Seamless Fallback: Public cloud chess evaluator for uncached middlegame/endgame FENs
  try {
    const fallbackRes = await fetch('https://chess-api.com/v1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen, depth: 12 }),
    });
    if (fallbackRes.ok) {
      const data = await fallbackRes.json();
      const mateNum =
        typeof data?.mate === 'number'
          ? data.mate
          : typeof data?.mate === 'string' && data.mate.trim() !== ''
          ? Number(data.mate)
          : undefined;
      const cpNum =
        typeof data?.centipawns === 'number'
          ? data.centipawns
          : typeof data?.centipawns === 'string' && data.centipawns.trim() !== ''
          ? Number(data.centipawns)
          : typeof data?.eval === 'number'
          ? Math.round(data.eval * 100)
          : undefined;

      if (
        (typeof mateNum === 'number' && !Number.isNaN(mateNum) && mateNum !== 0) ||
        (typeof cpNum === 'number' && !Number.isNaN(cpNum))
      ) {
        const formatted = formatEvalFromScore(cpNum, mateNum);
        return {
          ...formatted,
          depth: typeof data?.depth === 'number' ? data.depth : undefined,
          source: 'cloud-fallback',
        };
      }
    }
  } catch {
    // Graceful empty fallback below
  }

  return { text: '—', tone: 'neutral', source: 'none' };
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  lang,
  latestVersionTag,
  latestReleaseName,
  activeSlideId,
  onScrollToDownload,
  onOpenCloudPlay,
  onOpenAnalysis,
  onOpenHistory,
  onOpenPuzzles,
  hasLichessLinked = false,
}) => {
  const tr = <T,>(en: T, zh: T, fr: T): T =>
    lang === 'en' ? en : lang === 'fr' ? fr : zh;
  const [heroTilt, setHeroTilt] = useState<{
    rx: number;
    ry: number;
    gx: number;
    gy: number;
    active: boolean;
  }>({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const [nnueAccount, setNnueAccount] = useState<EngineAccountSnapshot>(() => ({
    ...INITIAL_NNUE_ACCOUNT,
    lastGame: loadCachedLastGame(
      'sparkfish_last_game_nnue_v1',
      INITIAL_NNUE_ACCOUNT.lastGame
    ),
  }));
  const [hceAccount, setHceAccount] = useState<EngineAccountSnapshot>(() => ({
    ...INITIAL_HCE_ACCOUNT,
    lastGame: loadCachedLastGame(
      'sparkfish_last_game_hce_v1',
      INITIAL_HCE_ACCOUNT.lastGame
    ),
  }));
  const [isSyncingAccounts, setIsSyncingAccounts] = useState<boolean>(false);
  const [accountsUpdatedAt, setAccountsUpdatedAt] = useState<string | null>(
    null
  );

  const trackedOngoingIdsRef = useRef<{ nnue: string | null; hce: string | null }>(
    {
      nnue: null,
      hce: null,
    }
  );
  const evalMetaRef = useRef<{
    nnue: { gameId: string | null; lastFetchedAt: number };
    hce: { gameId: string | null; lastFetchedAt: number };
  }>({
    nnue: { gameId: null, lastFetchedAt: 0 },
    hce: { gameId: null, lastFetchedAt: 0 },
  });

  const fetchSingleEngineAccount = useCallback(
    async (
      username: string,
      storageKey: string,
      trackKey: 'nnue' | 'hce',
      setAccount: React.Dispatch<React.SetStateAction<EngineAccountSnapshot>>,
      forceEvalRefresh = false
    ) => {
      try {
        const [userRes, currentRes, recentNdjsonRes] = await Promise.allSettled([
          fetch(`https://lichess.org/api/user/${username}`),
          fetch(
            `https://lichess.org/api/user/${username}/current-game?lastFen=true`,
            {
              headers: { Accept: 'application/json' },
            }
          ),
          fetch(
            `https://lichess.org/api/games/user/${username}?max=3&ongoing=false&opening=true`,
            { headers: { Accept: 'application/x-ndjson' } }
          ),
        ]);

        let nextPerfs: EngineAccountPerfs | null = null;
        let nextCounts: {
          all: number;
          win: number;
          draw: number;
          loss: number;
        } | null = null;
        let isPlaying = false;
        let playingUrl: string | undefined = undefined;
        let ongoingGameForEval: EngineLastGameData | null = null;

        if (userRes.status === 'fulfilled' && userRes.value.ok) {
          const userData = await userRes.value.json();
          if (userData?.perfs) {
            nextPerfs = userData.perfs;
          }
          if (userData?.count) {
            nextCounts = {
              all: userData.count.all ?? 0,
              win: userData.count.win ?? 0,
              draw: userData.count.draw ?? 0,
              loss: userData.count.loss ?? 0,
            };
          }
          isPlaying =
            Boolean(userData?.playing) || (userData?.count?.playing ?? 0) > 0;
          playingUrl =
            typeof userData?.playing === 'string'
              ? userData.playing
              : undefined;
        }

        let resolvedLastFinishedGame: EngineLastGameData | null = null;

        if (recentNdjsonRes.status === 'fulfilled' && recentNdjsonRes.value.ok) {
          const text = await recentNdjsonRes.value.text();
          if (text && !text.trim().startsWith('<')) {
            const lines = text.trim().split('\n').filter(Boolean);
            for (const line of lines) {
              try {
                const g = JSON.parse(line) as EngineLastGameData;
                if (
                  g &&
                  g.id &&
                  g.players &&
                  g.status !== 'started' &&
                  g.status !== 'created'
                ) {
                  resolvedLastFinishedGame = g;
                  break;
                }
              } catch {
                // Ignore invalid JSON line
              }
            }
          }
        }

        if (currentRes.status === 'fulfilled' && currentRes.value.ok) {
          const currentGame = (await currentRes.value.json()) as EngineLastGameData;
          if (currentGame && currentGame.id && currentGame.players) {
            if (
              currentGame.status !== 'started' &&
              currentGame.status !== 'created'
            ) {
              resolvedLastFinishedGame = currentGame;
              trackedOngoingIdsRef.current[trackKey] = null;
            } else {
              isPlaying = true;
              ongoingGameForEval = currentGame;
              const prevOngoingId = trackedOngoingIdsRef.current[trackKey];
              if (prevOngoingId && prevOngoingId !== currentGame.id) {
                try {
                  const exportRes = await fetch(
                    `https://lichess.org/game/export/${prevOngoingId}`,
                    { headers: { Accept: 'application/json' } }
                  );
                  if (exportRes.ok) {
                    const exportedGame =
                      (await exportRes.json()) as EngineLastGameData;
                    if (
                      exportedGame &&
                      exportedGame.id &&
                      exportedGame.status !== 'started'
                    ) {
                      resolvedLastFinishedGame = exportedGame;
                    }
                  }
                } catch {
                  // Ignore export error
                }
              }
              trackedOngoingIdsRef.current[trackKey] = currentGame.id;
            }
          }
        }

        const remainingTrackedId = trackedOngoingIdsRef.current[trackKey];
        if (!resolvedLastFinishedGame && remainingTrackedId && !isPlaying) {
          try {
            const exportRes = await fetch(
              `https://lichess.org/game/export/${remainingTrackedId}`,
              { headers: { Accept: 'application/json' } }
            );
            if (exportRes.ok) {
              const exportedGame = (await exportRes.json()) as EngineLastGameData;
              if (
                exportedGame &&
                exportedGame.id &&
                exportedGame.status !== 'started'
              ) {
                resolvedLastFinishedGame = exportedGame;
                trackedOngoingIdsRef.current[trackKey] = null;
              }
            }
          } catch {
            // Ignore
          }
        }

        if (resolvedLastFinishedGame) {
          try {
            localStorage.setItem(
              storageKey,
              JSON.stringify(resolvedLastFinishedGame)
            );
          } catch {
            // Ignore quota errors
          }
        }

        // Update base account telemetry first
        setAccount((prev) => ({
          ...prev,
          perfs: nextPerfs || prev.perfs,
          counts: nextCounts || prev.counts,
          isPlayingNow: isPlaying,
          playingUrl: isPlaying ? playingUrl || prev.playingUrl : undefined,
          liveEval: isPlaying ? prev.liveEval : null,
          isLoadingEval: isPlaying ? prev.isLoadingEval : false,
          lastGame: resolvedLastFinishedGame || prev.lastGame,
        }));

        // Live Cloud Eval refresh every 60 seconds while an ongoing match is active
        if (isPlaying && ongoingGameForEval) {
          const meta = evalMetaRef.current[trackKey];
          const now = Date.now();
          const isNewGame = meta.gameId !== ongoingGameForEval.id;
          const shouldRefreshEval =
            forceEvalRefresh ||
            isNewGame ||
            now - meta.lastFetchedAt >= EVAL_REFRESH_INTERVAL_MS;

          if (shouldRefreshEval) {
            evalMetaRef.current[trackKey] = {
              gameId: ongoingGameForEval.id,
              lastFetchedAt: now,
            };
            if (isNewGame) {
              setAccount((prev) => ({ ...prev, isLoadingEval: true }));
            }
            const ongoingFen = resolveFenFromOngoingGame(ongoingGameForEval);
            const nextEval = await fetchCloudEvalForFen(ongoingFen);
            // Guard against race condition if the game ended while eval was in flight
            if (evalMetaRef.current[trackKey].gameId === ongoingGameForEval.id) {
              setAccount((prev) =>
                prev.isPlayingNow
                  ? { ...prev, liveEval: nextEval, isLoadingEval: false }
                  : { ...prev, liveEval: null, isLoadingEval: false }
              );
            }
          }
        } else if (!isPlaying) {
          evalMetaRef.current[trackKey] = { gameId: null, lastFetchedAt: 0 };
        }
      } catch {
        // Keep current state on network failure
      }
    },
    []
  );

  const syncDualEngineAccounts = useCallback(
    async (forceEvalRefresh = false) => {
      setIsSyncingAccounts(true);
      try {
        await Promise.all([
          fetchSingleEngineAccount(
            'SparkchessEngine',
            'sparkfish_last_game_nnue_v1',
            'nnue',
            setNnueAccount,
            forceEvalRefresh
          ),
          fetchSingleEngineAccount(
            'SparkFish-HCE',
            'sparkfish_last_game_hce_v1',
            'hce',
            setHceAccount,
            forceEvalRefresh
          ),
        ]);
        const now = new Date();
        setAccountsUpdatedAt(
          `${String(now.getHours()).padStart(2, '0')}:${String(
            now.getMinutes()
          ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
        );
      } finally {
        setIsSyncingAccounts(false);
      }
    },
    [fetchSingleEngineAccount]
  );

  useEffect(() => {
    syncDualEngineAccounts(false);
    const timer = setInterval(() => syncDualEngineAccounts(false), 15000);
    return () => clearInterval(timer);
  }, [syncDualEngineAccounts]);

  const formatEngineLastMatch = (account: EngineAccountSnapshot) => {
    const game = account.lastGame;
    const whiteName = game.players.white.user?.name || 'White';
    const isEngineWhite =
      whiteName.toLowerCase() === account.username.toLowerCase();
    const engineSide = isEngineWhite ? game.players.white : game.players.black;
    const opponentSide = isEngineWhite ? game.players.black : game.players.white;
    const opponentName =
      opponentSide.user?.name || (isEngineWhite ? 'Black' : 'White');
    const opponentTitle = opponentSide.user?.title;
    const opponentRating = opponentSide.rating;
    const engineDiff = engineSide.ratingDiff;

    let outcomeType: 'win' | 'loss' | 'draw' = 'draw';
    if (game.winner) {
      const engineColor = isEngineWhite ? 'white' : 'black';
      outcomeType = game.winner === engineColor ? 'win' : 'loss';
    }

    const statusMapZh: Record<string, string> = {
      mate: '将死',
      resign: '认输',
      outoftime: '超时',
      timeout: '超时',
      stalemate: '逼和',
      draw: '和棋',
    };
    const statusMapEn: Record<string, string> = {
      mate: 'Checkmate',
      resign: 'Resignation',
      outoftime: 'Time out',
      timeout: 'Timeout',
      stalemate: 'Stalemate',
      draw: 'Draw',
    };
    const statusMapFr: Record<string, string> = {
      mate: 'Échec et mat',
      resign: 'Abandon',
      outoftime: 'Temps écoulé',
      timeout: 'Temps écoulé',
      stalemate: 'Pat',
      draw: 'Nulle',
    };

    const statusText =
      lang === 'en'
        ? statusMapEn[game.status] || game.status
        : lang === 'fr'
        ? statusMapFr[game.status] || game.status
        : statusMapZh[game.status] || game.status;

    const scoreText =
      outcomeType === 'win'
        ? isEngineWhite
          ? '1 - 0'
          : '0 - 1'
        : outcomeType === 'loss'
        ? isEngineWhite
          ? '0 - 1'
          : '1 - 0'
        : '½ - ½';

    const clockLabel =
      game.clock && typeof game.clock.initial === 'number'
        ? `${Math.round(game.clock.initial / 60)}+${game.clock.increment ?? 0}`
        : '';

    return {
      gameId: game.id,
      isEngineWhite,
      engineDiff,
      opponentName,
      opponentTitle,
      opponentRating,
      outcomeType,
      statusText,
      scoreText,
      speed: (game.speed || 'blitz').toUpperCase(),
      clockLabel,
      openingText: game.opening
        ? `${game.opening.eco ? `${game.opening.eco} ` : ''}${game.opening.name || ''}`.trim()
        : tr(
            'Standard Chess Opening',
            '标准国际象棋开局',
            'Ouverture standard'
          ),
    };
  };

  const showSlide = (id: string) => !activeSlideId || activeSlideId === id;

  return (
    <div className={activeSlideId ? 'w-full' : 'space-y-24 sm:space-y-28'}>
      {/* =====================================================================
          HERO SECTION — Crisp White Open-Canvas
         ===================================================================== */}
      {showSlide('hero') && (
      <section
        style={{ animationDelay: '60ms' }}
        className={`spark-reveal-item ${
          activeSlideId ? 'py-4 sm:py-8' : 'pt-12 sm:pt-20 lg:pt-24 pb-8 sm:pb-12'
        } grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center`}
      >
        {/* Left Column: SparkFish -> Subtitle -> Multicolor Free Accurate Powerful -> Description & Crayon Download CTA -> OS Icons */}
        <div className="lg:col-span-7 relative z-10">
          {/* Line 1 & Line 2 */}
          <h1 className="font-display tracking-tight text-balance">
            <span className="block text-5xl sm:text-6xl lg:text-[4.5rem] font-bold text-[#111827] leading-[1.06]">
              SparkFish
            </span>
            <span className="block text-xl sm:text-2xl lg:text-[1.85rem] font-medium text-[#374151] mt-3 sm:mt-4 leading-snug">
              {tr(
                '- A Chess Engine Powered by NNUE',
                '-搭载NNUE的国际象棋引擎',
                "- Un moteur d'échecs propulsé par NNUE"
              )}
            </span>
          </h1>

          {/* Line 3: Free Accurate Powerful — Flowing Rainbow Gradient Text */}
          <div className="mt-8 sm:mt-10 flex flex-wrap items-center gap-6 text-xs sm:text-sm font-mono-tabular font-bold tracking-[0.22em]">
            <span className="spark-rainbow-text bg-gradient-to-r from-[#F43F5E] via-[#F59E0B] to-[#EC4899] bg-clip-text text-transparent">
              {tr('Free', 'Free', 'Gratuit')}
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#10B981]" aria-hidden="true" />
            <span className="spark-rainbow-text bg-gradient-to-r from-[#10B981] via-[#06B6D4] to-[#3B82F6] bg-clip-text text-transparent">
              {tr('Accurate', 'Accurate', 'Précis')}
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-gradient-to-r from-[#3B82F6] to-[#8B5CF6]" aria-hidden="true" />
            <span className="spark-rainbow-text bg-gradient-to-r from-[#3B82F6] via-[#8B5CF6] to-[#F43F5E] bg-clip-text text-transparent">
              {tr('Powerful', 'Powerful', 'Puissant')}
            </span>
          </div>

          {/* Engine Description */}
          <p className="mt-7 sm:mt-8 text-sm sm:text-base text-[#4B5563] leading-[1.8] max-w-2xl whitespace-pre-line">
            {tr(
              'SparkFish is a powerful, free, and open-source chess engine written from scratch in C++20. Ready for GUI interfaces—configure it in seconds, whether you are analyzing your games, exploring different playing styles, or setting up opening books and endgame tablebases, SparkFish delivers an outstanding experience.\nSparkFish 4.1 Alpha now supports Linux and MacOS builds.',
              'SparkFish是使用C++20从0开始编写的强大且免费开源的国际象棋引擎。可用于GUI图形界面。即刻配置，无论是分析您的棋局，或是探索不同风格的下棋方式，亦或者想配置使用开局库与残局库，SparkFish都将能够带来出色的体验。\nSparkfish 4.1 Alpha现已支持Linux和MacOS版本。',
              "SparkFish est un moteur d'échecs puissant, gratuit et open-source écrit de zéro en C++20. Prêt pour les interfaces graphiques : configurez-le en un instant pour analyser vos parties, explorer différents styles de jeu ou utiliser des livres d'ouvertures et tables de finales, SparkFish offre une expérience remarquable.\nSparkFish 4.1 Alpha prend désormais en charge Linux et MacOS."
            )}
          </p>

          {/* Primary Rainbow Glass CTA + Colorful Glass GitHub Capsule */}
          <div className="mt-8 sm:mt-9 flex flex-wrap items-center gap-4">
            <CrayonDownloadButton onClick={onScrollToDownload} size="md">
              <Download className="w-4 h-4 transition-transform duration-300 group-hover:translate-y-0.5 group-hover:scale-110" />
              <span>
                {tr(
                  `Download ${latestReleaseName}`,
                  `下载最新版本 (${latestReleaseName})`,
                  `Télécharger ${latestReleaseName}`
                )}
              </span>
            </CrayonDownloadButton>

            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative inline-flex rounded-full p-[1.5px] bg-gradient-to-r from-[#3B82F6] via-[#06B6D4] to-[#10B981] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_10px_26px_-8px_rgba(6,182,212,0.45)] whitespace-nowrap"
            >
              <span className="px-5 py-2.5 rounded-full backdrop-blur-md bg-white/75 group-hover:bg-transparent text-sm font-medium text-[#181A1F] group-hover:text-white transition-all duration-300 inline-flex items-center gap-2">
                <span>
                  {tr('Source on GitHub', '查看 GitHub 源码', 'Code source GitHub')}
                </span>
                <ExternalLink className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </a>
          </div>

          {/* Line 4: Supported OS Icons Only — Unboxed, Large Vertical Gap Below */}
          <div
            className="mt-14 sm:mt-20 flex items-center gap-8 text-[#9CA3AF]"
            aria-label={tr(
              'Supported Operating Systems',
              '支持的操作系统',
              "Systèmes d'exploitation pris en charge"
            )}
          >
            {/* Android */}
            <span
              title="Android"
              className="hover:text-[#111827] transition-colors duration-150"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="w-5 h-5 sm:w-6 sm:h-6"
                aria-hidden="true"
              >
                <path d="M17.523 15.3414c-.5511 0-.9993-.4486-.9993-.9997s.4483-.9993.9993-.9993c.5511 0 .9993.4483.9993.9993.0001.5511-.4482.9997-.9993.9997m-11.046 0c-.5511 0-.9993-.4486-.9993-.9997s.4482-.9993.9993-.9993c.5511 0 .9993.4483.9993.9993 0 .5511-.4483.9997-.9993.9997m11.4045-6.02l1.9973-3.4592a.416.416 0 00-.1521-.5676.416.416 0 00-.5676.1521l-2.0223 3.503C15.5902 8.2439 13.8533 7.8508 12 7.8508s-3.5902.3931-5.1367 1.0989L4.841 5.4467a.4161.4161 0 00-.5677-.1521.4157.4157 0 00-.1521.5676l1.9973 3.4592C2.6889 11.1867.3432 14.6589 0 18.761h24c-.3435-4.1021-2.6892-7.5743-6.1185-9.4396" />
              </svg>
            </span>

            {/* Windows */}
            <span
              title="Windows"
              className="hover:text-[#111827] transition-colors duration-150"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="w-5 h-5 sm:w-[22px] sm:h-[22px]"
                aria-hidden="true"
              >
                <path d="M0 3.449L9.75 2.1v9.451H0m10.949-9.602L24 0v11.4H10.949M0 12.6h9.75v9.451L0 20.699M10.949 12.6H24V24l-12.9-1.801" />
              </svg>
            </span>

            {/* Linux */}
            <span
              title="Linux"
              className="hover:text-[#111827] transition-colors duration-150"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="w-5 h-5 sm:w-6 sm:h-6"
                aria-hidden="true"
              >
                <path d="M12 2C9.5 2 7.8 3.9 7.8 6.5c0 1.4.4 2.5.9 3.4-.9 1.3-1.8 3.1-1.8 5.2 0 1.8.6 3.3 1.5 4.3-.4.3-.9.7-.9 1.3 0 .8 1.1 1.3 2.5 1.3.9 0 1.7-.3 2-.8.3.5 1.1.8 2 .8 1.4 0 2.5-.5 2.5-1.3 0-.6-.5-1-.9-1.3.9-1 1.5-2.5 1.5-4.3 0-2.1-.9-3.9-1.8-5.2.5-.9.9-2 .9-3.4C16.2 3.9 14.5 2 12 2zm-1.4 3.8c.5 0 .9.5.9 1.1s-.4 1.1-.9 1.1-.9-.5-.9-1.1.4-1.1.9-1.1zm2.8 0c.5 0 .9.5.9 1.1s-.4 1.1-.9 1.1-.9-.5-.9-1.1.4-1.1.9-1.1zM12 8.2c1.1 0 2 .5 2 .9 0 .5-.9 1.1-2 1.1s-2-.6-2-1.1c0-.4.9-.9 2-.9zm0 3.3c1.9 0 3.2 1.8 3.2 4.1 0 2.1-1.3 3.7-3.2 3.7s-3.2-1.6-3.2-3.7c0-2.3 1.3-4.1 3.2-4.1z" />
              </svg>
            </span>

            {/* MacOS */}
            <span
              title="MacOS"
              className="hover:text-[#111827] transition-colors duration-150"
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                className="w-5 h-5 sm:w-6 sm:h-6"
                aria-hidden="true"
              >
                <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.08-.52 2.72-1.3" />
              </svg>
            </span>
          </div>
        </div>

        {/* Right Column: 3D Holographic Parallax Logo Stage + Counter-Rotating Rainbow Radar Rings */}
        <div
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = (e.clientX - rect.left) / rect.width;
            const ny = (e.clientY - rect.top) / rect.height;
            setHeroTilt({
              rx: (0.5 - ny) * 18,
              ry: (nx - 0.5) * 18,
              gx: Math.round(nx * 100),
              gy: Math.round(ny * 100),
              active: true,
            });
          }}
          onMouseLeave={() =>
            setHeroTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false })
          }
          className="lg:col-span-5 relative flex flex-col items-center text-center py-6 sm:py-8"
        >
          {/* Shimmering Chessboard Backdrop (z-0) */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 -inset-x-6 sm:-inset-x-10 -inset-y-6 flex items-center justify-center z-0 overflow-hidden"
          >
            <svg
              viewBox="0 0 320 320"
              className="w-[340px] h-[340px] sm:w-[440px] sm:h-[440px] lg:w-[480px] lg:h-[480px] hero-chessboard-fade"
              fill="none"
            >
              {Array.from({ length: 8 }).map((_, row) =>
                Array.from({ length: 8 }).map((__, col) => {
                  const isTinted = (row + col) % 2 === 1;
                  if (!isTinted) return null;
                  const palette = [
                    '#CBD5E1',
                    '#DDD6FE',
                    '#BAE6FD',
                    '#FDE68A',
                    '#FBCFE8',
                    '#A7F3D0',
                  ];
                  const fill = palette[(row * 3 + col) % palette.length];
                  return (
                    <rect
                      key={`${row}-${col}`}
                      x={col * 40}
                      y={row * 40}
                      width="40"
                      height="40"
                      fill={fill}
                      fillOpacity="0.45"
                    />
                  );
                })
              )}
            </svg>
          </div>

          {/* 3D Tilt Logo Container */}
          <div
            className="relative z-10 rounded-2xl overflow-hidden shadow-[0_26px_54px_-12px_rgba(59,130,246,0.28)]"
            style={{
              transform: `perspective(900px) rotateX(${heroTilt.rx}deg) rotateY(${heroTilt.ry}deg) scale(${
                heroTilt.active ? 1.04 : 1
              })`,
              transition: heroTilt.active
                ? 'transform 0.08s ease-out'
                : 'transform 0.5s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <img
              src={ENGINE_ICON_PATH}
              alt={tr(
                'SparkFish Official Ink-Wash Chessboard Fish Logo',
                'SparkFish 水墨棋盘跃鱼官方图标',
                'Logo officiel SparkFish'
              )}
              referrerPolicy="no-referrer"
              className="w-44 h-44 sm:w-56 sm:h-56 lg:w-64 lg:h-64 object-cover block"
            />
          </div>

          <div className="relative z-10 mt-6 space-y-2">
            <div className="font-display text-3xl sm:text-4xl font-bold text-[#111827] font-mono-tabular tracking-tight">
              {latestVersionTag.replace(/^v/i, '')}
            </div>
            <div className="text-xs font-mono-tabular text-[#6B7280] tracking-widest">
              NNUE · UCI · C++ · AGPL 3.0
            </div>
            <p className="pt-2 text-xs sm:text-sm text-[#4B5563] max-w-xs leading-relaxed">
              {tr(
                'Newly built NNUE evaluation, trained on the Stockfish-cleaned T80 dataset scored by Leela. This is the neural network version of SparkFish—powerful, beyond words.',
                '全新构建的nnue评估，使用来自Leela打分，SF清洗过的T80数据集进行训练。这是SparkFish的神经网络版本，强大，无需多言',
                "Nouvelle évaluation NNUE entraînée sur le jeu de données T80 noté par Leela et nettoyé par Stockfish. Voici la version réseau de neurones de SparkFish — une puissance qui parle d'elle-même."
              )}
            </p>
          </div>
        </div>
      </section>
      )}

      {/* =====================================================================
          HOW SPARKFISH WORKS + HISTORY & IDEAS CANVAS ENTRY (Combined Slide)
         ===================================================================== */}
      {showSlide('how-and-history') && (
      <div className="space-y-8 sm:space-y-10">
      <section
        id="how-it-works-section"
        style={{ animationDelay: '90ms' }}
        className="spark-reveal-item scroll-mt-24"
      >
        <div className="ink-rule" />

        <div className="py-10 sm:py-14 space-y-10">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1F] text-center tracking-tight">
            {tr(
              'How Does SparkFish Work?',
              'SparkFish是如何工作的？',
              'Comment fonctionne SparkFish ?'
            )}
          </h2>

          <div className="flex flex-col md:flex-row items-center justify-between gap-4 md:gap-3 lg:gap-4 max-w-[1120px] mx-auto">
            {/* Step 1: UCI输入局面 (Chessboard Icon) */}
            <div className="w-full md:w-auto flex flex-col items-center text-center gap-3.5 px-4 py-6 rounded-2xl bg-[#F2F2EF]/80 hover:bg-[#EAEAE5] transition-all duration-300 ease-out hover:-translate-y-1 flex-1">
              <div className="h-12 flex items-center justify-center text-[#181A1F]">
                <svg
                  viewBox="0 0 36 36"
                  className="w-10 h-10"
                  fill="none"
                  aria-hidden="true"
                >
                  <rect
                    x="3"
                    y="3"
                    width="30"
                    height="30"
                    rx="2"
                    stroke="currentColor"
                    strokeWidth="1.75"
                  />
                  <rect x="4" y="4" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                  <rect x="18" y="4" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                  <rect x="11" y="11" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                  <rect x="25" y="11" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                  <rect x="4" y="18" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                  <rect x="18" y="18" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                  <rect x="11" y="25" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                  <rect x="25" y="25" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                </svg>
              </div>
              <span className="text-sm sm:text-base font-medium text-[#181A1F] whitespace-nowrap">
                {tr('UCI Position Input', 'UCI输入局面', 'Position UCI')}
              </span>
            </div>

            <ArrowRight
              className="w-4 h-4 text-[#9CA3AF] shrink-0 rotate-90 md:rotate-0"
              aria-hidden="true"
            />

            {/* Step 2: 走法生成 (Pawn Icon) */}
            <div className="w-full md:w-auto flex flex-col items-center text-center gap-3.5 px-4 py-6 rounded-2xl bg-[#F2F2EF]/80 hover:bg-[#EAEAE5] transition-all duration-300 ease-out hover:-translate-y-1 flex-1">
              <div className="h-12 flex items-center justify-center text-[#181A1F]">
                <svg
                  viewBox="0 0 36 36"
                  className="w-10 h-10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="18" cy="10.5" r="4.5" />
                  <path d="M13.5 16.5h9" />
                  <path d="M15 16.5c-.6 4.2-2.8 7.8-4.5 10.5h15c-1.7-2.7-3.9-6.3-4.5-10.5" />
                  <path d="M9 31h18a2 2 0 0 0-2-2H11a2 2 0 0 0-2 2Z" />
                </svg>
              </div>
              <span className="text-sm sm:text-base font-medium text-[#181A1F] whitespace-nowrap">
                {tr('Move Generation', '走法生成', 'Génération de coups')}
              </span>
            </div>

            <ArrowRight
              className="w-4 h-4 text-[#9CA3AF] shrink-0 rotate-90 md:rotate-0"
              aria-hidden="true"
            />

            {/* Step 3: 深度搜索 (Search Magnifying Glass Icon) */}
            <div className="w-full md:w-auto flex flex-col items-center text-center gap-3.5 px-4 py-6 rounded-2xl bg-[#F2F2EF]/80 hover:bg-[#EAEAE5] transition-all duration-300 ease-out hover:-translate-y-1 flex-1">
              <div className="h-12 flex items-center justify-center text-[#181A1F]">
                <Search className="w-9 h-9" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <span className="text-sm sm:text-base font-medium text-[#181A1F] whitespace-nowrap">
                {tr('Deep Search', '深度搜索', 'Recherche profonde')}
              </span>
            </div>

            <ArrowRight
              className="w-4 h-4 text-[#9CA3AF] shrink-0 rotate-90 md:rotate-0"
              aria-hidden="true"
            />

            {/* Step 4: 静态推理 (CPU Icon) */}
            <div className="w-full md:w-auto flex flex-col items-center text-center gap-3.5 px-4 py-6 rounded-2xl bg-[#F2F2EF]/80 hover:bg-[#EAEAE5] transition-all duration-300 ease-out hover:-translate-y-1 flex-1">
              <div className="h-12 flex items-center justify-center text-[#181A1F]">
                <Cpu className="w-9 h-9" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <span className="text-sm sm:text-base font-medium text-[#181A1F] whitespace-nowrap">
                {tr('Static Inference', '静态推理', 'Inférence statique')}
              </span>
            </div>

            <ArrowRight
              className="w-4 h-4 text-[#9CA3AF] shrink-0 rotate-90 md:rotate-0"
              aria-hidden="true"
            />

            {/* Step 5: 输出着法 (Chessboard Icon + top-right Eval=x.xx) */}
            <div className="w-full md:w-auto flex flex-col items-center text-center gap-3.5 px-4 py-6 rounded-2xl bg-[#F2F2EF]/80 hover:bg-[#EAEAE5] transition-all duration-300 ease-out hover:-translate-y-1 flex-1">
              <div className="h-12 flex items-center justify-center text-[#181A1F]">
                <div className="relative inline-flex items-center justify-center">
                  <svg
                    viewBox="0 0 36 36"
                    className="w-10 h-10"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect
                      x="3"
                      y="3"
                      width="30"
                      height="30"
                      rx="2"
                      stroke="currentColor"
                      strokeWidth="1.75"
                    />
                    <rect x="4" y="4" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                    <rect x="18" y="4" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                    <rect x="11" y="11" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                    <rect x="25" y="11" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                    <rect x="4" y="18" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                    <rect x="18" y="18" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                    <rect x="11" y="25" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                    <rect x="25" y="25" width="7" height="7" fill="currentColor" fillOpacity="0.85" />
                  </svg>
                  <span className="absolute -top-2 left-[72%] px-1.5 py-0.5 bg-[#FAF9F6] rounded-full text-[11px] font-mono-tabular font-semibold text-[#D93829] whitespace-nowrap leading-none">
                    Eval=x.xx
                  </span>
                </div>
              </div>
              <span className="text-sm sm:text-base font-medium text-[#181A1F] whitespace-nowrap">
                {tr('Output Move', '输出着法', 'Coup joué')}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          HISTORY & IDEAS CANVAS ENTRY
         ===================================================================== */}
      <section
        id="history-section"
        style={{ animationDelay: '120ms' }}
        className="spark-reveal-item scroll-mt-24 space-y-6"
      >
        <div className="ink-rule" />

        <div className="pt-4 pb-2 flex flex-col items-center justify-center text-center gap-5">
          <h2 className="font-display italic text-xl sm:text-2xl font-bold text-[#181A1F] leading-snug max-w-3xl">
            {tr(
              'Explore the development history of SparkFish and the unique ideas woven into it',
              '了解SparkFish的开发历史，以及他所融入的独特想法和创意',
              "Découvrez l'histoire du développement de SparkFish et les idées uniques qu'il intègre"
            )}
          </h2>

          <button
            type="button"
            onClick={onOpenHistory}
            className="group relative inline-flex rounded-full p-[2px] bg-gradient-to-r from-[#F43F5E] via-[#F59E0B] via-[#10B981] via-[#3B82F6] to-[#8B5CF6] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-8px_rgba(139,92,246,0.5)] cursor-pointer"
          >
            <span className="px-8 py-3 rounded-full backdrop-blur-md bg-white/90 group-hover:bg-transparent text-sm font-semibold text-[#181A1F] group-hover:text-white inline-flex items-center gap-2 transition-all duration-300">
              <span>
                {tr('Open Canvas', '打开画布', 'Ouvrir le canevas')}
              </span>
              <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
            </span>
          </button>
        </div>
      </section>
      </div>
      )}

      {/* =====================================================================
          CORE NNUE ARCHITECTURE & TRAINING
         ===================================================================== */}
      {showSlide('nnue-architecture-section') && (
      <section
        id="nnue-architecture-section"
        style={{ animationDelay: '130ms' }}
        className="spark-reveal-item scroll-mt-24 space-y-5 sm:space-y-6"
      >
        <div className="ink-rule" />

        <div className="text-center pt-1">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1F] tracking-tight">
            {tr(
              'Core Evaluation Network & Training',
              '该引擎使用的核心评估网络及其训练',
              "Réseau d'évaluation central et entraînement"
            )}
          </h2>
        </div>

        <div className="rounded-2xl p-[1px] bg-gradient-to-r from-[#F43F5E]/35 via-[#06B6D4]/35 to-[#8B5CF6]/35">
          <div className="rounded-2xl bg-white/85 backdrop-blur-md px-5 py-4 sm:px-7 sm:py-5 space-y-3 text-[13px] sm:text-[14px] leading-relaxed text-[#2D3139]">
            <p>
              {tr(
                'SparkFish currently runs on NNUE (Efficiently Updatable Neural Network), enabling ultra-fast inference and computation on CPU. It is trained with the open-source GitHub project Bullet using a custom network architecture:',
                'SparkFish 目前搭载的是NNUE（高效可更新神经网络），可以在CPU上进行极快的推理和运算，该引擎使用Github的开源项目Bullet进行训练，我们采用的是自定义的架构的网络，如下所示：',
                "SparkFish repose actuellement sur un NNUE (Efficiently Updatable Neural Network), offrant une inférence et des calculs ultra-rapides sur CPU. Il est entraîné avec le projet open source Bullet sur GitHub selon une architecture personnalisée :"
              )}
            </p>
            <div className="overflow-x-auto rounded-xl bg-[#181A1F] px-4 py-2.5 text-center shadow-sm">
              <code className="font-mono-tabular text-[11px] sm:text-[13px] font-semibold tracking-wide text-[#F9FAFB] whitespace-nowrap">
                (35,584 -&gt; 1024) x 2 --[Pairwise CReLU]--&gt; 1024 -&gt; (16 [SCReLU] -&gt; 32 [SCReLU] -&gt; Concat(48) -&gt; 1) x 8
              </code>
            </div>
            <p>
              {tr(
                'We train on the Leela Chess Zero dataset distributed on Hugging Face under ODbL 1.0. For the architecture, we added Slider Threats (attacks and vulnerabilities involving sliding pieces). Unlike most engines such as Stockfish that use Full Threats, we restrict the attacking pieces to rook/queen/bishop, while extending the attacked targets to rook/queen/bishop and knight. We believe the primary tactical threats in real games come from sliding pieces, so we focused our network upgrade here while balancing the extra NPS overhead introduced by threat features.',
                '.我们采用的是在Huggingface上以ODbL 1.0分发的Leela Chess Zero的数据集进行训练。对于网络架构的选择：我们为该网络添加了滑动子力的进攻和受攻威胁(Slider Threats)。不同于类似Stockfish的大多数引擎采用的全量威胁特征(Full Threats)，我们将进攻方棋子限定为城堡/皇后/主教。而被攻击的对象则扩展到城堡/皇后/主教 以及骑士。我们相信实际对弈中的主要威胁来源于滑动子力产生的威胁，而我们则将网络升级的重点放在此处，同时综合考虑了威胁特征产生的额外NPS开销，并做了平衡。',
                "L'entraînement s'appuie sur le jeu de données Leela Chess Zero distribué sur Hugging Face sous licence ODbL 1.0. Concernant l'architecture, nous avons ajouté des menaces de pièces glissantes (Slider Threats). Contrairement à la plupart des moteurs comme Stockfish qui utilisent des menaces complètes (Full Threats), nous limitons les pièces attaquantes aux tours, dames et fous, tout en étendant les cibles attaquées aux tours, dames, fous et cavaliers. Nous estimons que les principales menaces en partie réelle proviennent des pièces glissantes, et avons ainsi concentré la mise à niveau du réseau sur cet aspect tout en équilibrant le surcoût NPS lié aux caractéristiques de menace."
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-stretch">
          <div className="md:col-span-7 rounded-2xl bg-[#F2F2EF]/90 border border-[#181A1F]/8 px-5 py-4 sm:px-6 sm:py-5 text-[13px] sm:text-[13.5px] leading-relaxed text-[#2D3139] flex items-center">
            <p>
              {lang === 'zh' ? (
                <>
                  训练器与具体推荐要求：对于当前网络，我们推荐使用Leela Chess Zero T80（经过强大的BT4 Transformer网络进行重新打分）的数据包进行训练，同时我们建议您在下载数据集时采用Histfix后缀的训练包，同时避免下载带有q后缀名的Binpack文件。Histfix的打分数据考虑了棋局进行的过程和历史，在某些局面下，他与不包含histfix的打分可能存在些许偏差。同时，我们强烈建议您同时采用{' '}
                  <a
                    href="https://hf-mirror.com/datasets/vondele/master-binpacks_relabel"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#0284C7] hover:text-[#0369A1] underline underline-offset-2 break-all"
                  >
                    https://hf-mirror.com/datasets/vondele/master-binpacks_relabel
                  </a>{' '}
                  链接当中的DFRC数据包和UHO数据包，来提供更丰富和多样的局面泛化能力。注意，DFRC和UHO的训练我们建议您过滤掉其处于2-6个子力区间的局面分布，转而采用T80数据集来补齐这一分布局面 。
                </>
              ) : lang === 'fr' ? (
                <>
                  Entraîneur et recommandations : pour ce réseau, nous recommandons les paquets Leela Chess Zero T80 (réévalués par le puissant réseau Transformer BT4), en choisissant les paquets avec le suffixe Histfix et en évitant les fichiers Binpack portant le suffixe q. Les scores Histfix tiennent compte du déroulement et de l&apos;historique de la partie, ce qui peut légèrement différer des scores sans histfix dans certaines positions. Nous recommandons également fortement d&apos;inclure les paquets DFRC et UHO disponibles sur{' '}
                  <a
                    href="https://hf-mirror.com/datasets/vondele/master-binpacks_relabel"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#0284C7] hover:text-[#0369A1] underline underline-offset-2 break-all"
                  >
                    https://hf-mirror.com/datasets/vondele/master-binpacks_relabel
                  </a>{' '}
                  afin d&apos;enrichir la diversité et la généralisation. Remarque : pour DFRC et UHO, nous conseillons de filtrer les positions comportant entre 2 et 6 pièces et d&apos;utiliser le jeu de données T80 pour couvrir cette tranche.
                </>
              ) : (
                <>
                  Trainer &amp; recommendations: for the current network, we recommend training with Leela Chess Zero T80 data packs (re-scored by the strong BT4 Transformer network). When downloading datasets, use packs with the Histfix suffix and avoid Binpack files with a q suffix. Histfix scores account for game progression and history, which can differ slightly from non-histfix evaluations in certain positions. We also strongly recommend combining DFRC and UHO data packs from{' '}
                  <a
                    href="https://hf-mirror.com/datasets/vondele/master-binpacks_relabel"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#0284C7] hover:text-[#0369A1] underline underline-offset-2 break-all"
                  >
                    https://hf-mirror.com/datasets/vondele/master-binpacks_relabel
                  </a>{' '}
                  for richer, more diverse position generalization. Note: for DFRC and UHO training, we recommend filtering out positions with 2–6 pieces and using the T80 dataset to fill that distribution instead.
                </>
              )}
            </p>
          </div>

          <div className="md:col-span-5 flex flex-col gap-4">
            <div className="flex-1 rounded-2xl bg-gradient-to-br from-[#F5F3FF]/90 to-[#ECFEFF]/90 border border-[#8B5CF6]/15 px-5 py-4 text-[13px] sm:text-[13.5px] leading-relaxed text-[#2D3139] flex items-center">
              <p>
                {tr(
                  'Hardware recommendations: unless you are training a GPU-inference Transformer network like Leela, we strongly advise against Nvidia V100/A10 GPUs—they are expensive and very inefficient for NNUE training, sometimes even slower than mid-to-high-end laptop GPUs. We recommend Bullet with an RTX 4090 or better, at least 32 GB RAM, around 400 GB of storage, and more than 8 GB of VRAM.',
                  '训练配置选择：若您并非在训练类似于Leela的基于GPU推理的TransFormer网络，我们强烈不建议您选择Nvidia V100/A10等GPU进行训练，其价格昂贵且对于NNUE训练来说效率极低，甚至未必强于少数笔记本的中高端显卡。我们建议您选择Bullet和RTX4090及以上的配置，搭配至少32GB内存和400G左右的存储空间，显存至少大于8GB。',
                  "Choix matériel : sauf si vous entraînez un réseau Transformer sur GPU comme Leela, nous déconseillons fortement les GPU Nvidia V100/A10, coûteux et très peu efficaces pour l'entraînement NNUE (parfois moins rapides que certaines cartes graphiques d'ordinateurs portables). Nous recommandons Bullet avec une RTX 4090 ou supérieure, au moins 32 Go de RAM, environ 400 Go de stockage et plus de 8 Go de VRAM."
                )}
              </p>
            </div>

            <div className="flex-1 rounded-2xl bg-gradient-to-br from-[#FFFBEB]/90 to-[#FDF2F8]/90 border border-[#F59E0B]/20 px-5 py-4 text-[13px] sm:text-[13.5px] leading-relaxed text-[#2D3139] flex items-center">
              <p>
                {lang === 'zh' ? (
                  <>
                    对于SparkFish的训练脚本，详情参考{' '}
                    <a
                      href="https://github.com/Charles017001/Sparkfish-Net"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#7C3AED] hover:text-[#6D28D9] underline underline-offset-2 break-all"
                    >
                      https://github.com/Charles017001/Sparkfish-Net
                    </a>
                    仓库内的内容。当前网络训练时间和参考规模:使用RTX4090，总训练轮次为1000个SuperBatch。每个SuperBatch吞吐量为1亿局面。搭配32GB内存和12核心CPU的情况下，总用时在12小时左右。
                  </>
                ) : lang === 'fr' ? (
                  <>
                    Pour les scripts d&apos;entraînement de SparkFish, consultez le dépôt{' '}
                    <a
                      href="https://github.com/Charles017001/Sparkfish-Net"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#7C3AED] hover:text-[#6D28D9] underline underline-offset-2 break-all"
                    >
                      https://github.com/Charles017001/Sparkfish-Net
                    </a>
                    . Durée et échelle de référence : sur une RTX 4090, pour 1 000 SuperBatches (100 millions de positions par SuperBatch), avec 32 Go de RAM et un CPU 12 cœurs, l&apos;entraînement total prend environ 12 heures.
                  </>
                ) : (
                  <>
                    For SparkFish training scripts, see{' '}
                    <a
                      href="https://github.com/Charles017001/Sparkfish-Net"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#7C3AED] hover:text-[#6D28D9] underline underline-offset-2 break-all"
                    >
                      https://github.com/Charles017001/Sparkfish-Net
                    </a>
                    . Reference training time and scale: on an RTX 4090 over 1,000 SuperBatches (100 million positions per SuperBatch) with 32 GB RAM and a 12-core CPU, total training time is around 12 hours.
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* =====================================================================
          ONLINE WASM PLAY + PGN MISTAKE ANALYSIS (Combined Slide)
         ===================================================================== */}
      {showSlide('play-and-analyze') && (
      <div className="space-y-6 sm:space-y-8">
      <section
        id="cloud-play-section"
        style={{ animationDelay: '140ms' }}
        className="spark-reveal-item scroll-mt-24"
      >
        <div className="spark-sheen rounded-[2.25rem] rounded-tr-lg bg-[#181A1F] bg-[radial-gradient(circle_at_85%_20%,rgba(217,56,41,0.22),transparent_55%)] text-[#FAF9F6] px-7 py-10 sm:px-12 sm:py-14 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {tr(
                'Ready to challenge SparkFish?',
                '想尝试对抗 SparkFish？',
                'Prêt à défier SparkFish ?'
              )}
            </h2>
            <p className="text-sm text-[#FAF9F6]/70">
              {tr(
                'Play directly against SparkFish NNUE in your browser — powered by WebAssembly.',
                '无需下载，直接在浏览器中与 SparkFish 实时对弈。',
                'Affrontez SparkFish NNUE directement dans votre navigateur.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCloudPlay}
            className="group shrink-0 relative inline-flex rounded-full p-[1.5px] bg-gradient-to-r from-[#F43F5E] via-[#F59E0B] to-[#8B5CF6] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-8px_rgba(244,63,94,0.5)] cursor-pointer"
          >
            <span className="px-7 py-3 rounded-full backdrop-blur-md bg-white/90 group-hover:bg-transparent text-sm font-semibold text-[#181A1F] group-hover:text-white inline-flex items-center gap-2 transition-all duration-300">
              <span>
                {tr('Play Online', '在线对弈', 'Jouer en ligne')}
              </span>
              <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
            </span>
          </button>
        </div>
      </section>

      {/* =====================================================================
          PGN MISTAKE ANALYSIS ENTRY
         ===================================================================== */}
      <section
        id="pgn-analysis-section"
        style={{ animationDelay: '160ms' }}
        className="spark-reveal-item scroll-mt-24"
      >
        <div className="spark-sheen rounded-[2.25rem] rounded-bl-lg bg-gradient-to-br from-[#F2F2EF] to-[#EAEAE5] text-[#181A1F] px-7 py-8 sm:px-12 sm:py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {tr(
                'Analyze your mistakes with SparkFish and elevate your play',
                '使用SparkFish来分析您的失误，提升您的水平',
                'Analysez vos erreurs avec SparkFish et progressez'
              )}
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenAnalysis}
            className="group shrink-0 relative inline-flex rounded-full p-[1.5px] bg-gradient-to-r from-[#10B981] via-[#06B6D4] to-[#3B82F6] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-8px_rgba(16,185,129,0.5)] cursor-pointer"
          >
            <span className="px-7 py-3 rounded-full backdrop-blur-md bg-white/80 group-hover:bg-transparent text-sm font-semibold text-[#181A1F] group-hover:text-white inline-flex items-center gap-2 transition-all duration-300">
              <span>
                {tr('Analyze', '分析', 'Analyser')}
              </span>
              <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
            </span>
          </button>
        </div>
      </section>

      {/* =====================================================================
          LICHESS ONLINE PUZZLES ENTRY
         ===================================================================== */}
      <section
        id="puzzles-section"
        style={{ animationDelay: '180ms' }}
        className="spark-reveal-item scroll-mt-24"
      >
        <div className="spark-sheen rounded-[2.25rem] rounded-tl-lg bg-gradient-to-br from-[#F5F3FF] via-[#FDF2F8] to-[#FFFBEB] text-[#181A1F] px-7 py-8 sm:px-12 sm:py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 border border-[#8B5CF6]/15">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {tr(
                'Sharpen your tactics with live Lichess puzzles',
                '挑战 Lichess 在线国际象棋谜题',
                'Aiguisez votre tactique avec les exercices Lichess'
              )}
            </h2>
            {!hasLichessLinked && (
              <p className="text-xs text-[#6B7280]">
                {tr(
                  'Link your Lichess account to unlock',
                  '关联 Lichess 账号后解锁',
                  'Liez votre compte Lichess pour débloquer'
                )}
              </p>
            )}
          </div>

          {hasLichessLinked ? (
            <button
              type="button"
              onClick={onOpenPuzzles}
              className="group shrink-0 relative inline-flex rounded-full p-[1.5px] bg-gradient-to-r from-[#8B5CF6] via-[#EC4899] to-[#F59E0B] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-8px_rgba(139,92,246,0.5)] cursor-pointer"
            >
              <span className="px-7 py-3 rounded-full backdrop-blur-md bg-white/85 group-hover:bg-transparent text-sm font-semibold text-[#181A1F] group-hover:text-white inline-flex items-center gap-2 transition-all duration-300">
                <span>
                  {tr('Challenge Puzzles!', '挑战谜题！', 'Défi tactique !')}
                </span>
                <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="shrink-0 inline-flex items-center gap-2 px-7 py-3 rounded-full bg-[#D1D5DB] text-[#6B7280] text-sm font-semibold cursor-not-allowed opacity-80"
            >
              <span>
                {tr('Challenge Puzzles!', '挑战谜题！', 'Défi tactique !')}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>
      </div>
      )}

      {/* =====================================================================
          03 · DUAL LICHESS ENGINE ACCOUNTS (Unboxed 2-Column Overview)
         ===================================================================== */}
      {showSlide('dual-engines-section') && (
      <section
        id="dual-engines-section"
        style={{ animationDelay: '200ms' }}
        className="spark-reveal-item scroll-mt-24 space-y-8"
      >
        <div className="ink-rule" />

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-6">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1F]">
            {tr(
              'Two Official Bots: Neural Network & Hand-Crafted Evaluation',
              '2 个引擎账号，分别搭载神经网络与手工评估',
              'Deux bots officiels : Réseau de neurones & Évaluation manuelle'
            )}
          </h2>

          <div className="flex items-center gap-4 self-start sm:self-end shrink-0 text-xs">
            {accountsUpdatedAt && (
              <span className="font-mono-tabular text-[#6B7280]">
                {tr(
                  `Synced ${accountsUpdatedAt}`,
                  `同步于 ${accountsUpdatedAt}`,
                  `Mis à jour à ${accountsUpdatedAt}`
                )}
              </span>
            )}
            <button
              type="button"
              onClick={() => syncDualEngineAccounts(true)}
              disabled={isSyncingAccounts}
              className="group relative inline-flex rounded-full p-[1.5px] bg-gradient-to-r from-[#06B6D4] via-[#3B82F6] to-[#8B5CF6] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_-6px_rgba(59,130,246,0.45)] cursor-pointer disabled:opacity-50"
            >
              <span className="px-3.5 py-1.5 rounded-full backdrop-blur-md bg-white/80 group-hover:bg-transparent text-[#181A1F] group-hover:text-white font-medium inline-flex items-center gap-1.5 transition-all duration-300">
                <RefreshCw
                  className={`w-3.5 h-3.5 transition-transform duration-300 group-hover:rotate-90 ${
                    isSyncingAccounts ? 'animate-spin' : ''
                  }`}
                />
                <span>{tr('Refresh', '刷新战况', 'Actualiser')}</span>
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 pt-2">
          {[
            {
              key: 'nnue',
              account: nnueAccount,
              archTagZh: '神经网络评估 · K32H3 NNUE',
              archTagEn: 'Neural Network Eval · K32H3 NNUE',
              archTagFr: 'Évaluation NNUE · K32H3',
              urlDisplay: 'lichess.org/@/SparkchessEngine',
              isDark: true,
            },
            {
              key: 'hce',
              account: hceAccount,
              archTagZh: '传统手工评估 · Classical HCE',
              archTagEn: 'Hand-Crafted Eval · Classical HCE',
              archTagFr: 'Évaluation manuelle · HCE classique',
              urlDisplay: 'lichess.org/@/SparkFish-HCE',
              isDark: false,
            },
          ].map(({ key, account, archTagZh, archTagEn, archTagFr, urlDisplay, isDark }) => {
            const matchInfo = formatEngineLastMatch(account);
            const rapidPerf = account.perfs.rapid;
            const blitzPerf = account.perfs.blitz;
            const bulletPerf = account.perfs.bullet;

            return (
              <div
                key={key}
                className={`spark-sheen p-6 sm:p-8 space-y-6 transition-all duration-300 ease-out hover:-translate-y-1 ${
                  isDark
                    ? 'rounded-[2.25rem] rounded-tl-lg bg-[#181A1F] bg-[radial-gradient(circle_at_85%_15%,rgba(217,56,41,0.18),transparent_55%)] text-[#FAF9F6] hover:shadow-[0_24px_48px_-16px_rgba(24,26,31,0.4)]'
                    : 'rounded-[2.25rem] rounded-br-lg bg-gradient-to-br from-[#F2F2EF] to-[#EAE8E3] text-[#181A1F] hover:shadow-[0_18px_36px_-16px_rgba(24,26,31,0.16)]'
                }`}
              >
                {/* Account Header */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-mono-tabular font-semibold ${
                          isDark
                            ? 'bg-[#D93829] text-[#FAF9F6]'
                            : 'bg-[#181A1F] text-[#FAF9F6]'
                        }`}
                      >
                        BOT
                      </span>
                      <h3 className="font-display text-xl sm:text-2xl font-bold">
                        {account.displayName}
                      </h3>

                      {account.isPlayingNow && (
                        <span
                          className={`ml-1 px-2.5 py-0.5 rounded-full text-xs font-mono-tabular inline-flex items-baseline gap-1.5 ${
                            isDark ? 'bg-[#FAF9F6]/10' : 'bg-[#FAF9F6]'
                          }`}
                          title={
                            account.liveEval?.depth
                              ? `${
                                  account.liveEval.source === 'lichess-cloud'
                                    ? 'Lichess Cloud Eval'
                                    : 'Cloud Eval'
                                } · Depth ${account.liveEval.depth} (${tr(
                                  'White perspective · refreshes every 1 min',
                                  '白方视角 · 每1分钟自动刷新',
                                  'Point de vue Blancs · actualisé chaque minute'
                                )})`
                              : tr(
                                  'Live Cloud Eval (refreshes every 1 min)',
                                  '实时云端评估（每1分钟自动刷新）',
                                  'Évaluation cloud en direct (actualisée chaque minute)'
                                )
                          }
                        >
                          <span className={isDark ? 'text-[#FAF9F6]/60' : 'text-[#6B7280]'}>
                            Eval:
                          </span>
                          <span
                            className={
                              account.isLoadingEval && !account.liveEval
                                ? isDark
                                  ? 'text-[#FAF9F6]/70'
                                  : 'text-[#4B5563]'
                                : account.liveEval?.tone === 'positive'
                                ? 'text-[#10B981] font-semibold'
                                : account.liveEval?.tone === 'negative'
                                ? 'text-[#D93829] font-semibold'
                                : isDark
                                ? 'text-[#FAF9F6] font-semibold'
                                : 'text-[#181A1F] font-semibold'
                            }
                          >
                            {account.isLoadingEval && !account.liveEval
                              ? '...'
                              : account.liveEval?.text || '—'}
                          </span>
                        </span>
                      )}
                    </div>

                    {account.isPlayingNow && account.playingUrl ? (
                      <a
                        href={account.playingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-full bg-[#059669]/15 text-xs font-mono-tabular text-[#10B981] hover:bg-[#059669]/25 inline-flex items-center gap-1.5 transition-colors"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                        <span>
                          {tr('Live Playing', '正在对局中', 'En partie')}
                        </span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span
                        className={`text-xs font-mono-tabular ${
                          account.isPlayingNow
                            ? 'text-[#10B981]'
                            : isDark
                            ? 'text-[#FAF9F6]/60'
                            : 'text-[#6B7280]'
                        }`}
                      >
                        {account.isPlayingNow
                          ? tr('Live Playing', '正在对局中', 'En partie')
                          : tr(archTagEn, archTagZh, archTagFr)}
                      </span>
                    )}
                  </div>

                  <a
                    href={account.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1.5 text-xs font-mono-tabular transition-colors ${
                      isDark
                        ? 'text-[#FAF9F6]/65 hover:text-[#FAF9F6]'
                        : 'text-[#4B5563] hover:text-[#181A1F]'
                    }`}
                  >
                    <span>{urlDisplay}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {/* Current Ratings Row */}
                <div className="space-y-3">
                  <div
                    className={`flex items-center justify-between text-xs ${
                      isDark ? 'text-[#FAF9F6]/60' : 'text-[#6B7280]'
                    }`}
                  >
                    <span>
                      {tr('Current Ratings', '当前等级分', 'Classements actuels')}
                    </span>
                    <span className="font-mono-tabular">
                      {tr(
                        `${account.counts.all} Games (${account.counts.win}W / ${account.counts.draw}D / ${account.counts.loss}L)`,
                        `累计 ${account.counts.all} 局 (${account.counts.win}胜 / ${account.counts.draw}和 / ${account.counts.loss}负)`,
                        `${account.counts.all} parties (${account.counts.win}V / ${account.counts.draw}N / ${account.counts.loss}D)`
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 sm:gap-4">
                    {[
                      {
                        label: tr('Rapid', '快棋', 'Rapide'),
                        perf: rapidPerf,
                        isProv: rapidPerf?.prov || (rapidPerf?.games ?? 0) === 0,
                      },
                      {
                        label: tr('Blitz', '超快棋', 'Blitz'),
                        perf: blitzPerf,
                        isProv: blitzPerf?.prov || (blitzPerf?.games ?? 0) < 10,
                      },
                      {
                        label: tr('Bullet', '子弹棋', 'Bullet'),
                        perf: bulletPerf,
                        isProv: bulletPerf?.prov || (bulletPerf?.games ?? 0) === 0,
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className={`rounded-2xl p-3.5 space-y-1 transition-transform duration-200 hover:scale-[1.02] ${
                          isDark ? 'bg-[#FAF9F6]/[0.06]' : 'bg-[#FAF9F6]'
                        }`}
                      >
                        <div
                          className={`text-xs ${
                            isDark ? 'text-[#FAF9F6]/60' : 'text-[#6B7280]'
                          }`}
                        >
                          {item.label} ({item.perf?.games ?? 0})
                        </div>
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-mono-tabular text-xl sm:text-2xl font-bold">
                            {item.perf?.rating ?? 3000}
                            {item.isProv ? '?' : ''}
                          </span>
                          {typeof item.perf?.prog === 'number' &&
                            item.perf.prog !== 0 && (
                              <span
                                className={`text-xs font-mono-tabular font-medium ${
                                  item.perf.prog > 0
                                    ? 'text-[#10B981]'
                                    : 'text-[#D93829]'
                                }`}
                              >
                                {item.perf.prog > 0
                                  ? `+${item.perf.prog}`
                                  : item.perf.prog}
                              </span>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Last Finished Match Summary */}
                <div
                  className={`rounded-2xl p-4 space-y-2 text-xs ${
                    isDark ? 'bg-[#FAF9F6]/[0.05]' : 'bg-[#FAF9F6]'
                  }`}
                >
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 ${
                      isDark ? 'text-[#FAF9F6]/60' : 'text-[#6B7280]'
                    }`}
                  >
                    <span>
                      {tr(
                        'Last Finished Match',
                        '上一局已结束对战',
                        'Dernière partie terminée'
                      )}
                    </span>
                    <span
                      className={`font-mono-tabular ${
                        isDark ? 'text-[#FAF9F6]/80' : 'text-[#4B5563]'
                      }`}
                    >
                      {matchInfo.speed}
                      {matchInfo.clockLabel ? ` · ${matchInfo.clockLabel}` : ''}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-mono-tabular font-semibold ${
                          matchInfo.outcomeType === 'win'
                            ? 'text-[#10B981]'
                            : matchInfo.outcomeType === 'loss'
                            ? 'text-[#D93829]'
                            : isDark
                            ? 'text-[#FAF9F6]'
                            : 'text-[#374151]'
                        }`}
                      >
                        {matchInfo.outcomeType === 'win'
                          ? tr(
                              `WIN ${matchInfo.scoreText}`,
                              `胜 ${matchInfo.scoreText}`,
                              `VICTOIRE ${matchInfo.scoreText}`
                            )
                          : matchInfo.outcomeType === 'loss'
                          ? tr(
                              `LOSS ${matchInfo.scoreText}`,
                              `负 ${matchInfo.scoreText}`,
                              `DÉFAITE ${matchInfo.scoreText}`
                            )
                          : tr(
                              `DRAW ${matchInfo.scoreText}`,
                              `和 ${matchInfo.scoreText}`,
                              `NULLE ${matchInfo.scoreText}`
                            )}
                      </span>
                      <span className={isDark ? 'text-[#FAF9F6]/30' : 'text-[#9CA3AF]'}>
                        ·
                      </span>
                      <span className={isDark ? 'text-[#FAF9F6]/75' : 'text-[#4B5563]'}>
                        {matchInfo.statusText}
                      </span>
                      {typeof matchInfo.engineDiff === 'number' && (
                        <span
                          className={`font-mono-tabular ${
                            matchInfo.engineDiff >= 0
                              ? 'text-[#10B981]'
                              : 'text-[#D93829]'
                          }`}
                        >
                          (
                          {matchInfo.engineDiff >= 0
                            ? `+${matchInfo.engineDiff}`
                            : matchInfo.engineDiff}
                          )
                        </span>
                      )}
                    </div>

                    <a
                      href={`https://lichess.org/${matchInfo.gameId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`font-mono-tabular inline-flex items-center gap-1 transition-colors ${
                        isDark
                          ? 'text-[#FAF9F6]/70 hover:text-[#FAF9F6]'
                          : 'text-[#4B5563] hover:text-[#181A1F]'
                      }`}
                    >
                      <span>lichess.org/{matchInfo.gameId}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 ${
                      isDark ? 'text-[#FAF9F6]/75' : 'text-[#4B5563]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={isDark ? 'text-[#FAF9F6]/50' : 'text-[#6B7280]'}>
                        {tr('vs.', '对手:', 'vs')}
                      </span>
                      {matchInfo.opponentTitle && (
                        <span className="font-mono-tabular text-[#D93829]">
                          {matchInfo.opponentTitle}
                        </span>
                      )}
                      <a
                        href={`https://lichess.org/@/${matchInfo.opponentName}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`font-semibold hover:underline truncate ${
                          isDark ? 'text-[#FAF9F6]' : 'text-[#181A1F]'
                        }`}
                      >
                        {matchInfo.opponentName}
                      </a>
                      <span
                        className={`font-mono-tabular ${
                          isDark ? 'text-[#FAF9F6]/50' : 'text-[#6B7280]'
                        }`}
                      >
                        ({matchInfo.opponentRating ?? '—'})
                      </span>
                    </div>

                    <span
                      className={`font-mono-tabular truncate ${
                        isDark ? 'text-[#FAF9F6]/50' : 'text-[#6B7280]'
                      }`}
                    >
                      {matchInfo.openingText}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      )}

      {/* =====================================================================
          04 · COMPUTE SUPPORT APPEAL, Q&A & FUTURE ROADMAP
         ===================================================================== */}
      {showSlide('support-section') && (
      <section
        id="support-section"
        style={{ animationDelay: '220ms' }}
        className="spark-reveal-item scroll-mt-24 space-y-8"
      >
        <div className="ink-rule" />

        <div className="spark-sheen rounded-[2.25rem] rounded-tr-lg bg-gradient-to-br from-[#F2F2EF] via-[#F7F2EE] to-[#EDE9E4] p-7 sm:p-10 space-y-5 max-w-4xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1F]">
            {tr(
              'We Need Your Support!',
              '我们需要你的支持！',
              'Nous avons besoin de votre soutien !'
            )}
          </h2>
          <p className="text-sm sm:text-base text-[#4B5563] leading-[1.85]">
            {tr(
              'Since the release of SparkFish, as we push toward even higher playing strength, our solo developer’s local compute resources have become severely insufficient. We sincerely hope friends with spare compute power (GPUs preferred, for NNUE training) can come help us. We can offer compensation for your contribution, and your name will also be recorded in SparkFish’s future acknowledgments and Hall of Thanks!',
              '自SparkFish发布以来，随着我们往更高水平进军，个人开发者的本地算力资源已严重不足。我们真诚希望有多余算力的朋友（GPU优先，用于训练NNUE）能够前来帮助我们。我们可以为您提供一定的报酬。同时您也将被记录在SparkFish未来的感谢名单中！',
              "Depuis la sortie de SparkFish, alors que nous visons un niveau de jeu toujours plus élevé, les ressources locales de notre développeur indépendant ne suffisent plus. Nous espérons sincèrement que des contributeurs disposant de puissance de calcul disponible (GPU de préférence, pour l'entraînement NNUE) pourront nous aider. Une rémunération peut être proposée, et votre nom figurera dans les remerciements officiels de SparkFish !"
            )}
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3 text-sm font-mono-tabular">
            <a
              href="mailto:466166077@qq.com"
              className="px-4 py-2.5 rounded-full bg-[#FAF9F6] hover:bg-[#181A1F] text-[#181A1F] hover:text-[#FAF9F6] inline-flex items-center gap-2.5 transition-all duration-300 hover:-translate-y-0.5"
            >
              <Mail className="w-4 h-4" />
              <span>466166077@qq.com</span>
            </a>

            <div className="px-4 py-2.5 rounded-full bg-[#FAF9F6] inline-flex items-center gap-2.5 text-[#181A1F] select-all">
              <svg
                className="w-4 h-4 text-[#4B5563] shrink-0"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189z" />
              </svg>
              <span>miraclesme_54290_15005 (Discord)</span>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* Developer Q&A Section (Compact 2-Column Slide — No Inner Scroll) */}
      {showSlide('qa-section') && (
      <section
        id="qa-section"
        style={{ animationDelay: '240ms' }}
        className="spark-reveal-item scroll-mt-24 space-y-4"
      >
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#181A1F]">
            {tr(
              'Frequently Asked Questions (Q&A)',
              '常见问答 (Q&A)',
              'Foire aux questions (FAQ)'
            )}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
          {[
            {
              num: '01',
              bubbleStyle:
                'bg-gradient-to-br from-[#FFE4E6]/90 to-[#FEF3C7]/90 border border-[#F43F5E]/35 shadow-[0_10px_28px_-12px_rgba(244,63,94,0.35)]',
              badgeColor: 'text-[#E11D48]',
              q: tr(
                'Can we challenge the Bot on Lichess or watch its games online?',
                '我们是否有机会在 Lichess 平台上挑战机器人或观看对局？',
                'Peut-on défier le bot sur Lichess ou regarder ses parties en ligne ?'
              ),
              a: tr(
                'Lichess.org serves as our primary vanguard platform for testing the newest builds of the engine. Currently, it only supports direct Bot-vs-Bot matches; due to local hardware constraints, we do not currently enable multi-game concurrency or open challenges from human accounts—though you can watch SparkFish’s live games and replay logs online anytime.',
                'Lichess.org 是我们测试引擎最新版本的先行平台。目前只支持 Bot 直接相互比赛，由于本地硬件原因，暂时不开放多个棋局并行及人类账号挑战功能，但你仍然可以随时在线观看 SparkFish 的实时精彩对局与棋谱复盘。',
                "Lichess.org est notre plateforme principale pour tester les toutes dernières versions du moteur. Pour l'instant, seuls les matchs Bot contre Bot sont activés en raison des limites matérielles locales ; toutefois, vous pouvez suivre les parties de SparkFish en direct et revoir les archives à tout moment."
              ),
            },
            {
              num: '02',
              bubbleStyle:
                'bg-gradient-to-br from-[#D1FAE5]/90 to-[#CFFAFE]/90 border border-[#10B981]/35 shadow-[0_10px_28px_-12px_rgba(16,185,129,0.35)]',
              badgeColor: 'text-[#059669]',
              q: tr(
                'Will beta builds be released on GitHub to try the latest developments early?',
                '目前 GitHub 端会发行测试版本以供提前体验最新进度吗？',
                'Des versions bêta sont-elles publiées sur GitHub pour tester les nouveautés en avance ?'
              ),
              a: tr(
                'Yes. We publish the latest DEV / Pre-release builds directly on GitHub Releases so anyone can download and test them immediately.',
                '我们会在 GitHub 端上传最新的 DEV 测试版本，所有用户都可以直接下载并进行体验。',
                'Oui. Nous publions les dernières versions DEV / Pre-release directement sur GitHub Releases afin que chacun puisse les télécharger et les tester immédiatement.'
              ),
            },
            {
              num: '03',
              bubbleStyle:
                'bg-gradient-to-br from-[#DBEAFE]/90 to-[#EDE9FE]/90 border border-[#3B82F6]/35 shadow-[0_10px_28px_-12px_rgba(59,130,246,0.35)]',
              badgeColor: 'text-[#2563EB]',
              q: tr(
                'Is SparkFish a Stockfish derivative, or an independently developed engine?',
                'SparkFish 是 Stockfish 的衍生分支，还是独立自研的引擎？',
                'SparkFish est-il un dérivé de Stockfish ou un moteur développé indépendamment ?'
              ),
              a: tr(
                'Starting from Spark 3.0 onward, we purged legacy forked code and rebuilt SparkFish from scratch as an independently developed, ultra-lightweight pure NNUE chess engine.',
                '自 Spark 3.0 起，我们已经彻底推倒重写，如今的 SparkFish 是完全自主开发的极致轻量化纯 NNUE 国际象棋引擎。',
                "Depuis Spark 3.0, nous avons entièrement supprimé l'ancien code dérivé et reconstruit SparkFish de zéro comme un moteur d'échecs purement NNUE indépendant et ultra-léger."
              ),
            },
            {
              num: '04',
              bubbleStyle:
                'bg-gradient-to-br from-[#F3E8FF]/90 to-[#FCE7F3]/90 border border-[#8B5CF6]/35 shadow-[0_10px_28px_-12px_rgba(139,92,246,0.35)]',
              badgeColor: 'text-[#7C3AED]',
              q: tr(
                'Is this project completely free and permanently open-source?',
                '该项目是否免费，并永久保持开源？',
                'Ce projet est-il entièrement gratuit et open-source de façon permanente ?'
              ),
              a: tr(
                'Absolutely. The GitHub repository is licensed under the AGPL 3.0 protocol, and we welcome fellow developers to exchange ideas and improve the engine together.',
                '这是必然的，GitHub 仓库已写入 AGPL 3.0 开源协议；同时我们希望与更多开发者交流探讨，共同完善这款国际象棋引擎。',
                'Absolument. Le dépôt GitHub est distribué sous licence AGPL 3.0, et nous invitons les autres développeurs à échanger et à faire évoluer le moteur ensemble.'
              ),
            },
          ].map((qa, idx) => (
            <motion.div
              key={qa.num}
              initial={{ opacity: 0, y: 22, scale: 0.96 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                type: 'spring',
                stiffness: 260,
                damping: 20,
                delay: idx * 0.08,
              }}
              className="rounded-2xl backdrop-blur-md bg-white/55 border border-white/70 shadow-[0_10px_24px_-14px_rgba(24,26,31,0.12)] p-3.5 sm:p-4 space-y-2.5 flex flex-col justify-between group hover:bg-white/75 transition-colors duration-300"
            >
              {/* Colorful Question Bubble (Right-aligned) */}
              <div className="flex justify-end">
                <div
                  className={`max-w-[94%] rounded-xl rounded-tr-xs px-3 py-2 transition-transform duration-300 group-hover:-translate-y-0.5 ${qa.bubbleStyle}`}
                >
                  <div className={`flex items-center gap-1.5 text-[10px] font-mono-tabular font-bold mb-0.5 ${qa.badgeColor}`}>
                    <span>Q{qa.num}</span>
                  </div>
                  <h3 className="text-xs sm:text-[13px] font-semibold text-[#181A1F] leading-snug">
                    {qa.q}
                  </h3>
                </div>
              </div>

              {/* SparkFish Reply Bubble (Left-aligned with flowing rainbow border) */}
              <div className="flex items-end gap-2">
                <img
                  src={ENGINE_ICON_PATH}
                  alt="SparkFish"
                  className="w-6 h-6 rounded-lg object-cover shrink-0 shadow-xs"
                />
                <div className="max-w-[94%] p-[1.5px] rounded-xl rounded-bl-xs spark-rainbow-border shadow-[0_8px_20px_-12px_rgba(139,92,246,0.3)]">
                  <div className="rounded-[calc(0.75rem-1.5px)] rounded-bl-xs bg-[#181A1F] text-[#FAF9F6]/90 px-3 py-2 text-[11px] sm:text-xs leading-relaxed">
                    {qa.a}
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>
      )}

      {/* Future Roadmap Section */}
      {showSlide('roadmap-section') && (
      <section
        id="roadmap-section"
        style={{ animationDelay: '260ms' }}
        className="spark-reveal-item scroll-mt-24 space-y-6"
      >
        <div className="ink-rule" />

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-6">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1F]">
            {tr('Future Roadmap', '未来规划', 'Feuille de route')}
          </h2>

          <a
            href="https://github.com/Lester-chess/Sparkfish-NNUE-Pack"
            target="_blank"
            rel="noopener noreferrer"
            className="group relative inline-flex rounded-full p-[1.5px] bg-gradient-to-r from-[#F59E0B] via-[#F43F5E] to-[#8B5CF6] self-start sm:self-end whitespace-nowrap shrink-0 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-8px_rgba(244,63,94,0.45)]"
          >
            <span className="px-4 py-1.5 rounded-full backdrop-blur-md bg-white/80 group-hover:bg-transparent text-xs font-mono-tabular text-[#181A1F] group-hover:text-white inline-flex items-center gap-1.5 transition-all duration-300">
              <span>Sparkfish-NNUE-Pack</span>
              <ExternalLink className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </a>
        </div>

        <div className="max-w-4xl rounded-[2.25rem] rounded-bl-lg bg-gradient-to-br from-[#F2F2EF] to-[#EAEAE5] p-7 sm:p-9 space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular">
            <span className="px-3 py-1 rounded-full bg-[#181A1F] text-[#FAF9F6]">
              01 · CCRL
            </span>
            <span className="w-4 h-px bg-[#181A1F]/20" aria-hidden="true" />
            <span className="px-3 py-1 rounded-full bg-[#FAF9F6] text-[#181A1F]">
              02 · NNUE-Pack
            </span>
            <span className="w-4 h-px bg-[#181A1F]/20" aria-hidden="true" />
            <span className="px-3 py-1 rounded-full bg-[#FAF9F6] text-[#D93829]">
              03 · UCI & Syzygy
            </span>
          </div>
          {lang === 'en' ? (
            <p className="text-sm sm:text-base text-[#4B5563] leading-[1.9]">
              Through our relentless efforts, SparkFish has evolved from an early engine prone to blunders into a 2800+ ELO pure NNUE engine with an ultra-clean architecture. As our first step forward, we hope to submit it to CCRL tournaments to establish an authoritative computer chess ELO rating. For the second step, thanks to our ground-up 3.0+ refactor, we will focus on both search-side optimizations and continuous training of higher-dimensional NNUE networks—regularly published at{' '}
              <a
                href="https://github.com/Lester-chess/Sparkfish-NNUE-Pack"
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono-tabular text-[#111827] underline decoration-[#111827]/30 hover:decoration-[#111827] break-all"
              >
                github.com/Lester-chess/Sparkfish-NNUE-Pack
              </a>
              . For our third step, we plan to support richer UCI customization options and explore Syzygy endgame tablebase support (without bundling bulky tablebase files). Above all, we hope everyone enjoys the beauty and joy of chess!
            </p>
          ) : lang === 'fr' ? (
            <p className="text-sm sm:text-base text-[#4B5563] leading-[1.9]">
              Grâce à nos efforts continus, SparkFish est passé d&apos;un premier prototype sujet aux gaffes à un moteur purement NNUE dépassant 2800 ELO doté d&apos;une architecture épurée. Notre première étape consiste à le soumettre aux tournois CCRL afin d&apos;établir un classement ELO officiel de référence. En deuxième étape, forts de la refonte complète depuis la 3.0, nous poursuivrons l&apos;optimisation de la recherche et l&apos;entraînement continu de réseaux NNUE plus profonds — publiés régulièrement sur{' '}
              <a
                href="https://github.com/Lester-chess/Sparkfish-NNUE-Pack"
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono-tabular text-[#111827] underline decoration-[#111827]/30 hover:decoration-[#111827] break-all"
              >
                github.com/Lester-chess/Sparkfish-NNUE-Pack
              </a>
              . Enfin, nous prévoyons d&apos;enrichir les options UCI personnalisables et d&apos;explorer la prise en charge des tables de finales Syzygy (sans alourdir le binaire). Avant tout, nous espérons que chacun prendra plaisir à jouer aux échecs !
            </p>
          ) : (
            <p className="text-sm sm:text-base text-[#4B5563] leading-[1.9]">
              经过我们的不懈努力，Sparkfish已经从最初漏招频出、基本功能常常崩溃的引擎，进化成为 2800+ ELO、拥有优秀架构的纯 NNUE 引擎。我们希望接下来第一步将其引入 CCRL 比赛进行测评，以确立引擎权威的电脑象棋 ELO 评分。第二步，得益于 3.0 以来彻底重构的轻量级代码结构，我们将优先从搜索端深入优化，同时持续训练更高维度的 NNUE 神经网络——权重文件将定期发布在{' '}
              <a
                href="https://github.com/Lester-chess/Sparkfish-NNUE-Pack"
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono-tabular text-[#111827] underline decoration-[#111827]/30 hover:decoration-[#111827] break-all mx-0.5"
              >
                github.com/Lester-chess/Sparkfish-NNUE-Pack
              </a>{' '}
              中（每个网络均会注明兼容的引擎版本）。第三步我们将支持更多人性化、可定制的 UCI 选项，并探索引入残局库支持（引擎本体不附带庞大残局库文件）。希望大家都能享受国际象棋的乐趣，玩得开心！
            </p>
          )}
        </div>
      </section>
      )}

    </div>
  );
};
