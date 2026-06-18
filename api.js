import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  Crown,
  Filter,
  Goal,
  Layers3,
  LineChart,
  ListChecks,
  Lock,
  RadioTower,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  User,
  WalletCards,
} from 'lucide-react';
import {
  LIVE_ANALYSIS_REFRESH_MS,
  RADAR_REFRESH_MS,
  loadEconomyFootballRadar,
  loadFixtureAnalysis,
} from './services/api.js';
import './styles.css';

const strategyCards = [
  { name: 'Acima de 1.5 gols', hit: '82%', rule: 'Média ofensiva alta + pressão nos últimos 20 min' },
  { name: 'Escanteios no 1º tempo', hit: '74%', rule: 'Times com 5+ cantos combinados antes do intervalo' },
  { name: 'Cartões ao vivo', hit: '69%', rule: 'Rivalidade, árbitro rigoroso e faltas acima da média' },
];

const tabs = [
  { id: 'radar', label: 'Radar', icon: RadioTower },
  { id: 'finder', label: 'Buscar', icon: Search },
  { id: 'accumulator', label: 'Acum.', icon: Layers3 },
  { id: 'strategies', label: 'Estratégias', icon: ListChecks },
  { id: 'account', label: 'Conta', icon: User },
];

function App() {
  const [tab, setTab] = useState('radar');
  const [selectedId, setSelectedId] = useState('');
  const [market, setMarket] = useState('goals');
  const [query, setQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [analysisById, setAnalysisById] = useState({});
  const [radarState, setRadarState] = useState({
    matches: [],
    status: 'loading',
    mode: 'demo',
    loadedAt: '',
    error: '',
    quota: {},
  });

  async function refreshRadar(options = {}) {
    if (!options.silent) {
      setRadarState((current) => ({ ...current, status: 'loading' }));
    }
    const payload = await loadEconomyFootballRadar();
    setRadarState({
      matches: payload.matches,
      status: payload.error ? 'fallback' : 'ready',
      mode: payload.mode,
      loadedAt: payload.loadedAt,
      error: payload.error ?? '',
      quota: payload.quota ?? {},
    });
    setSelectedId((current) => current || payload.matches[0]?.id || '');
  }

  useEffect(() => {
    refreshRadar();
    const timer = window.setInterval(() => {
      refreshRadar({ silent: true });
    }, RADAR_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  const selected = radarState.matches.find((match) => match.id === selectedId) ?? radarState.matches[0];

  useEffect(() => {
    const currentAnalysis = analysisById[selected?.id];
    const loadedAt = currentAnalysis?.analysis?.loadedAt ? new Date(currentAnalysis.analysis.loadedAt).getTime() : 0;
    const shouldRefreshLive = selected?.status === 'ao vivo' && Date.now() - loadedAt > LIVE_ANALYSIS_REFRESH_MS;

    if (
      !selected?.id ||
      currentAnalysis?.status === 'loading' ||
      (currentAnalysis?.status === 'ready' && !shouldRefreshLive)
    ) {
      return;
    }

    let cancelled = false;
    setAnalysisById((current) => ({
      ...current,
      [selected.id]: { status: 'loading', analysis: null },
    }));

    loadFixtureAnalysis(selected, { force: shouldRefreshLive }).then((analysis) => {
      if (cancelled) {
        return;
      }
      setAnalysisById((current) => ({
        ...current,
        [selected.id]: { status: 'ready', analysis },
      }));
    });

    return () => {
      cancelled = true;
    };
  }, [selected?.id, selected?.score, selected?.elapsed, selected?.status, analysisById]);

  const filteredMatches = useMemo(() => {
    return radarState.matches.filter((match) => {
      const haystack = `${match.home} ${match.away} ${match.league}`.toLowerCase();
      const matchesQuery = haystack.includes(query.toLowerCase());
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'live' && match.status === 'ao vivo') ||
        (statusFilter === 'upcoming' && match.status === 'pre-jogo');
      return matchesQuery && matchesStatus && (!favoritesOnly || match.favorite);
    });
  }, [favoritesOnly, query, radarState.matches, statusFilter]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="icon-button" aria-label="Voltar">
          <ChevronLeft size={20} />
        </button>
        <div className="brand-lockup" aria-label="BetVision">
          <img src="/betvision-logo.png" alt="BetVision" className="app-logo" />
        </div>
        <button className="icon-button" aria-label="Alertas">
          <Bell size={20} />
        </button>
      </header>

      <main>
        {tab === 'radar' && (
          <RadarView
            matches={filteredMatches}
            selected={selected}
            setSelectedId={setSelectedId}
            market={market}
            setMarket={setMarket}
            query={query}
            setQuery={setQuery}
            favoritesOnly={favoritesOnly}
            setFavoritesOnly={setFavoritesOnly}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            radarState={radarState}
            refreshRadar={refreshRadar}
            analysisById={analysisById}
          />
        )}
        {tab === 'finder' && <FinderView matches={radarState.matches} setSelectedId={setSelectedId} setTab={setTab} />}
        {tab === 'accumulator' && <AccumulatorView matches={radarState.matches} />}
        {tab === 'strategies' && <StrategiesView />}
        {tab === 'account' && <AccountView />}
      </main>

      <nav className="bottom-tabs" aria-label="Navegação principal">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function RadarView(props) {
  const {
    matches,
    selected,
    setSelectedId,
    market,
    setMarket,
    query,
    setQuery,
    favoritesOnly,
    setFavoritesOnly,
    statusFilter,
    setStatusFilter,
    radarState,
    refreshRadar,
    analysisById,
  } = props;
  const leagueGroups = useMemo(() => groupMatchesByLeague(matches), [matches]);

  return (
    <section className="screen">
      <ApiStatus radarState={radarState} refreshRadar={refreshRadar} />
      <FunctionRail />

      <div className="search-row">
        <label className="search-box">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar time, liga ou país"
          />
        </label>
        <button
          className={`icon-button ${favoritesOnly ? 'selected' : ''}`}
          onClick={() => setFavoritesOnly(!favoritesOnly)}
          aria-label="Filtrar favoritos"
        >
          <Filter size={19} />
        </button>
      </div>

      <div className="status-filter" aria-label="Filtrar jogos por status">
        <button className={statusFilter === 'all' ? 'active' : ''} onClick={() => setStatusFilter('all')}>
          Todos
        </button>
        <button className={statusFilter === 'live' ? 'active' : ''} onClick={() => setStatusFilter('live')}>
          Ao vivo
        </button>
        <button className={statusFilter === 'upcoming' ? 'active' : ''} onClick={() => setStatusFilter('upcoming')}>
          Vai começar
        </button>
      </div>

      <div className="kpi-strip">
        <Metric icon={Activity} label="Ao vivo" value={String(matches.filter((match) => match.status === 'ao vivo').length)} />
        <Metric icon={Goal} label="Gols no radar" value={String(Math.round(matches.reduce((sum, match) => sum + match.goals, 0)))} />
        <Metric icon={ShieldCheck} label="Confiança" value={`${Math.round(matches.reduce((sum, match) => sum + match.confidence, 0) / Math.max(matches.length, 1))}%`} />
      </div>

      <div className="section-head">
        <div>
          <h2>Eventos principais</h2>
          <p>{leagueGroups.length} campeonatos monitorados</p>
        </div>
        <button className="text-action">Hoje</button>
      </div>

      <div className="match-list">
        {radarState.status === 'loading' && <SkeletonList />}
        {radarState.status !== 'loading' && matches.length === 0 && (
          <div className="empty-state">
            <strong>Nenhum jogo encontrado</strong>
            <span>Ajuste a busca, o status ou remova o filtro de favoritos.</span>
          </div>
        )}
        {radarState.status !== 'loading' && leagueGroups.map((group) => (
          <section className="league-section" key={group.id}>
            <div className="league-head">
              <div>
                <strong>{group.league}</strong>
                <span>{group.countryName} - {group.matches.length} jogos</span>
              </div>
              <div className="league-counters">
                {group.liveCount > 0 && <span>{group.liveCount} ao vivo</span>}
                {group.upcomingCount > 0 && <span>{group.upcomingCount} vai começar</span>}
              </div>
            </div>

            {group.matches.map((match) => (
              <React.Fragment key={match.id}>
                <button
                  className={`match-card ${selected?.id === match.id ? 'current' : ''}`}
                  onClick={() => setSelectedId(match.id)}
                >
                  <div className="match-meta">
                    <span>{match.country}</span>
                    <span>
                      {match.status === 'ao vivo'
                        ? `${match.statusLong || 'Ao vivo'} ${match.elapsed ? `${match.elapsed}'` : ''}`
                        : match.priority === 'principal'
                          ? 'evento principal'
                          : match.status}
                    </span>
                    <span>{match.time}</span>
                  </div>
                  <div className="teams-row">
                    <strong>{match.home}</strong>
                    <span>{match.score}</span>
                    <strong>{match.away}</strong>
                  </div>
                  <div className="signal-row">
                    <span className={`status ${match.status.replace(' ', '-')}`}>{match.status}</span>
                    <span>
                      {match.confidence}% de confiança - odd {match.odds}
                      {match.oddsProvider ? ` (${match.oddsProvider})` : ''}
                    </span>
                    {match.favorite && <Star size={16} fill="currentColor" />}
                  </div>
                </button>
                {selected?.id === match.id && (
                  <MatchDetails
                    selected={selected}
                    market={market}
                    setMarket={setMarket}
                    analysisState={analysisById[selected.id]}
                  />
                )}
              </React.Fragment>
            ))}
          </section>
        ))}
      </div>
    </section>
  );
}

function groupMatchesByLeague(matches) {
  const groups = new Map();

  matches.forEach((match) => {
    const id = match.leagueId ?? `${match.country}-${match.league}`;
    if (!groups.has(id)) {
      groups.set(id, {
        id,
        league: match.league,
        countryName: match.countryName ?? match.country,
        matches: [],
        liveCount: 0,
        upcomingCount: 0,
      });
    }

    const group = groups.get(id);
    group.matches.push(match);
    if (match.status === 'ao vivo') {
      group.liveCount += 1;
    }
    if (match.status === 'pre-jogo') {
      group.upcomingCount += 1;
    }
  });

  return Array.from(groups.values()).sort((a, b) => {
    const statusScore = (b.liveCount * 3 + b.upcomingCount) - (a.liveCount * 3 + a.upcomingCount);
    return statusScore || a.league.localeCompare(b.league);
  });
}

function ApiStatus({ radarState, refreshRadar }) {
  const isLoading = radarState.status === 'loading';
  const label = radarState.mode === 'api' || radarState.mode === 'api+sportmonks'
    ? radarState.mode === 'api+sportmonks' ? 'APIs + SportMonks conectadas' : 'APIs conectadas'
    : 'Modo demonstração';

  return (
    <div className={`api-status ${radarState.mode}`}>
      <div>
        <strong>{isLoading ? 'Atualizando radar...' : label}</strong>
        <span>
          API-SPORTS ao vivo + The Odds API + SportMonks round 396705
          {radarState.loadedAt ? ` - ${formatLoadedAt(radarState.loadedAt)}` : ''}
        </span>
      </div>
      <button className="icon-button" onClick={refreshRadar} disabled={isLoading} aria-label="Atualizar APIs">
        <RefreshCw size={18} className={isLoading ? 'spin' : ''} />
      </button>
    </div>
  );
}

function FunctionRail() {
  const items = [
    { icon: Activity, label: 'Tempo real', value: '60s' },
    { icon: LineChart, label: 'Probabilidades', value: 'Por jogo' },
    { icon: ShieldCheck, label: 'Árbitro', value: 'Referência' },
    { icon: WalletCards, label: 'Odds', value: 'Multi API' },
  ];

  return (
    <div className="function-rail" aria-label="Funções ativas">
      {items.map(({ icon: Icon, label, value }) => (
        <div className="function-pill" key={label}>
          <Icon size={16} />
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

function MatchDetails({ selected, market, setMarket, analysisState }) {
  const analysis = analysisState?.analysis;
  const isLoading = analysisState?.status === 'loading';
  const probabilities = analysis?.probabilities ?? selected.probabilities ?? {};
  const teamStats = analysis?.teamStats ?? selected.teamStats ?? {};
  const refereeReference = analysis?.refereeReference;
  const markets = [
    { id: 'goals', label: 'Gols', value: selected.goals, suffix: 'xG' },
    { id: 'corners', label: 'Cantos', value: selected.corners, suffix: 'média' },
    { id: 'cards', label: 'Cartões', value: selected.cards, suffix: 'média' },
  ];

  return (
    <section className="details-panel">
      <div className="section-head compact">
        <div>
          <h2>{selected.home} x {selected.away}</h2>
          <p>{selected.league} - {selected.time}</p>
        </div>
        <button className="icon-button" aria-label="Compartilhar análise">
          <Share2 size={18} />
        </button>
      </div>

      <div className={`analysis-source ${isLoading ? 'loading' : ''}`}>
        <strong>{isLoading ? 'Calculando probabilidades reais...' : analysis?.source ?? 'Estimativa BetVision'}</strong>
        <span>
          {isLoading
            ? 'Buscando previsões e estatísticas específicas deste jogo.'
            : selected.status === 'ao vivo'
              ? `${analysis?.advice ?? ''} Dados ao vivo atualizados automaticamente.`
              : analysis?.advice}
        </span>
      </div>

      <div className="segmented">
        {markets.map((item) => (
          <button
            key={item.id}
            className={market === item.id ? 'active' : ''}
            onClick={() => setMarket(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="radar-card">
        <div>
          <span className="eyebrow">Radar de {marketLabel(market)}</span>
          <strong>{markets.find((item) => item.id === market)?.value}</strong>
          <p>{markets.find((item) => item.id === market)?.suffix} com tendência positiva</p>
        </div>
        <SparkLine data={selected.momentum} />
      </div>

      <div className="probability-panel">
        <h3>Probabilidades da partida</h3>
        <ProbabilityBar label={selected.home} value={probabilities.homeWin ?? 0} />
        <ProbabilityBar label="Empate" value={probabilities.draw ?? 0} />
        <ProbabilityBar label={selected.away} value={probabilities.awayWin ?? 0} />
      </div>

      <div className="market-probabilities">
        <MiniStat label="Acima de 1.5" value={`${probabilities.over15 ?? 0}%`} />
        <MiniStat label="Acima de 2.5" value={`${probabilities.over25 ?? 0}%`} />
        <MiniStat label="Ambas marcam" value={`${probabilities.bothScore ?? 0}%`} />
      </div>

      {refereeReference && <RefereePanel referee={refereeReference} />}

      <div className="team-comparison">
        <TeamPanel title="Mandante" team={teamStats.home} />
        <TeamPanel title="Visitante" team={teamStats.away} />
      </div>

      <div className="detail-grid">
        <MiniStat label="Últimos 5" value="4 verdes" />
        <MiniStat label="Mandante" value="68%" />
        <MiniStat label="Visitante" value="57%" />
        <MiniStat label="Ranking" value="#3 liga" />
      </div>
    </section>
  );
}

function FinderView({ matches, setSelectedId, setTab }) {
  const bestMatches = matches.slice(1, 8);

  return (
    <section className="screen">
      <ScreenHeader
        icon={Search}
        title="Buscador de jogos"
        description="Encontre partidas pelo perfil estatístico ideal."
        meta={`${bestMatches.length} sugestões`}
      />

      <div className="filter-panel">
        <Control label="Mercado" value="Acima de gols, cantos e cartões" />
        <Control label="Confiança mínima" value="70%" />
        <Control label="Horário" value="Próximas 12 horas" />
        <Control label="Ligas" value="Brasil, Inglaterra, Espanha" />
      </div>

      <div className="section-head">
        <h2>Melhores entradas</h2>
        <button className="text-action">Salvar filtro</button>
      </div>

      {bestMatches.length === 0 && (
        <div className="empty-state">
          <strong>Nenhum jogo para sugerir agora</strong>
          <span>O radar vai atualizar automaticamente quando novos dados chegarem.</span>
        </div>
      )}

      {bestMatches.map((match) => (
        <button
          key={match.id}
          className="finder-row"
          onClick={() => {
            setSelectedId(match.id);
            setTab('radar');
          }}
        >
          <div>
            <strong>{match.home} x {match.away}</strong>
            <span>{match.league} - {match.time}</span>
          </div>
          <b>{match.confidence}%</b>
        </button>
      ))}
    </section>
  );
}

function AccumulatorView({ matches }) {
  const picks = matches.slice(0, 3).map((match) => `${match.home} ${match.goals >= 2.5 ? 'acima de 1.5 gols' : 'dupla chance'} - odd ${match.odds}`);
  const combinedTrust = picks.length ? Math.max(42, 82 - picks.length * 6) : 0;

  return (
    <section className="screen">
      <ScreenHeader
        icon={Layers3}
        title="Acumulador"
        description="Monte combinadas com sinais independentes."
        meta={`${picks.length} seleções`}
      />
      <div className="ticket">
        {(picks.length ? picks : ['Aguardando jogos da API']).map((pick, index) => (
          <div className="ticket-row" key={pick}>
            <span>{index + 1}</span>
            <strong>{pick}</strong>
            <small>{index === 0 ? '88%' : index === 1 ? '76%' : '71%'}</small>
          </div>
        ))}
        <div className="ticket-total">
          <span>Confiança combinada</span>
          <strong>{combinedTrust}%</strong>
        </div>
      </div>
      <div className="app-note">
        <ShieldCheck size={18} />
        <span>As seleções usam sinais independentes do radar, odds e estatísticas da partida.</span>
      </div>
      <button className="primary-button">
        <WalletCards size={18} />
        Simular entrada
      </button>
    </section>
  );
}

function StrategiesView() {
  return (
    <section className="screen">
      <ScreenHeader
        icon={ListChecks}
        title="Estratégias"
        description="Crie, acompanhe e compartilhe métodos."
        meta={`${strategyCards.length} modelos`}
      />
      {strategyCards.map((strategy) => (
        <article className="strategy-card" key={strategy.name}>
          <div>
            <strong>{strategy.name}</strong>
            <p>{strategy.rule}</p>
          </div>
          <span>{strategy.hit}</span>
        </article>
      ))}
      <button className="primary-button">
        <Share2 size={18} />
        Compartilhar estrategia
      </button>
    </section>
  );
}

function AccountView() {
  const appModules = [
    { label: 'API-SPORTS', value: 'Ao vivo' },
    { label: 'The Odds API', value: 'Odds' },
    { label: 'SportMonks', value: 'Referências' },
    { label: 'Cache local', value: 'Ativo' },
  ];

  return (
    <section className="screen">
      <div className="profile-band">
        <div className="avatar">EV</div>
        <div>
          <h2>Plano Vision Pro</h2>
          <p>Alertas, recursos premium e multi radar ativos.</p>
        </div>
        <Crown size={22} />
      </div>
      <div className="module-grid">
        {appModules.map((module) => (
          <div className="module-card" key={module.label}>
            <span>{module.label}</span>
            <strong>{module.value}</strong>
          </div>
        ))}
      </div>
      <div className="menu-list">
        <MenuItem icon={LineChart} label="Premium" value="Ativo" />
        <MenuItem icon={RadioTower} label="Multi Radar" value="6 jogos" />
        <MenuItem icon={BookOpen} label="Tutorial e FAQ" value="Abrir" />
        <MenuItem icon={CalendarDays} label="Pagamentos" value="Pix/cartão" />
        <MenuItem icon={Lock} label="Segurança" value="2FA" />
      </div>
    </section>
  );
}

function ScreenHeader({ icon: Icon, title, description, meta }) {
  return (
    <div className="screen-header">
      <div className="screen-icon">
        <Icon size={22} />
      </div>
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {meta && <span>{meta}</span>}
    </div>
  );
}

function Metric({ icon: Icon, label, value }) {
  return (
    <div className="metric">
      <Icon size={18} />
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ProbabilityBar({ label, value }) {
  return (
    <div className="probability-row">
      <div>
        <span>{label}</span>
        <strong>{value}%</strong>
      </div>
      <div className="probability-track">
        <span style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function TeamPanel({ title, team }) {
  if (!team) {
    return null;
  }

  return (
    <article className="team-panel">
      <span>{title}</span>
      <strong>{team.name}</strong>
      <div>
        <MiniStat label="Ataque" value={`${team.attack}%`} />
        <MiniStat label="Defesa" value={`${team.defense}%`} />
        <MiniStat label="Forma" value={`${team.form}%`} />
      </div>
    </article>
  );
}

function RefereePanel({ referee }) {
  return (
    <article className="referee-panel">
      <div>
        <span>Referência de arbitragem</span>
        <strong>{referee.name}</strong>
        <small>{referee.country} - {referee.source}</small>
      </div>
      <div className="referee-grid">
        <MiniStat label="Liga recente" value={referee.latestLeague} />
        <MiniStat label="Último jogo" value={referee.latestFixture} />
        <MiniStat label="Placar" value={referee.latestScore} />
        <MiniStat label="Cartões ref." value={String(referee.cards || '-')} />
      </div>
    </article>
  );
}

function MiniStat({ label, value }) {
  return (
    <div className="mini-stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Control({ label, value }) {
  return (
    <label className="control-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </label>
  );
}

function MenuItem({ icon: Icon, label, value }) {
  return (
    <button className="menu-item">
      <Icon size={19} />
      <span>{label}</span>
      <strong>{value}</strong>
    </button>
  );
}

function SkeletonList() {
  return Array.from({ length: 3 }, (_, index) => (
    <div className="skeleton-card" key={index}>
      <span />
      <strong />
      <small />
    </div>
  ));
}

function SparkLine({ data }) {
  const points = data.map((value, index) => `${index * 18},${90 - value}`).join(' ');

  return (
    <svg className="sparkline" viewBox="0 0 108 74" role="img" aria-label="Tendência do radar">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      {data.map((value, index) => (
        <circle key={`${value}-${index}`} cx={index * 18} cy={90 - value} r="3.5" />
      ))}
    </svg>
  );
}

function marketLabel(market) {
  return market === 'corners' ? 'escanteios' : market === 'cards' ? 'cartões' : 'gols';
}

function formatLoadedAt(value) {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

createRoot(document.getElementById('root')).render(<App />);
