<script lang="ts">
  import { formatMemoryApprox, formatNumber, formatPercent } from '../lib/model/format';
  import { MAP_CELLS, mapRegions, type RegionKey } from '../lib/model/memoryMap';
  import type { MemoryBudget } from '../lib/model/types';

  let { budget, connections }: { budget: MemoryBudget; connections: number } = $props();

  let mode = $state<'sustained' | 'worst'>('sustained');
  let highlighted = $state<RegionKey | null>(null);

  const regions = $derived(mapRegions(budget, mode));
  const cells = $derived(
    regions.flatMap((region) => Array.from({ length: region.cells }, () => region.key)),
  );
  const workMb = $derived(
    mode === 'worst'
      ? budget.worstCaseMb - budget.sharedBuffersMb - budget.maintenanceReserveMb
      : budget.workMemCommittedMb,
  );
  const demandMb = $derived(budget.sharedBuffersMb + budget.maintenanceReserveMb + workMb);
  const busy = $derived(mode === 'worst' ? connections : budget.workMemConcurrency);

  const legend = $derived(
    [
      {
        key: 'sb' as const,
        label: 'Shared buffers',
        detail: 'PostgreSQL’s own cache, claimed at startup',
        mb: budget.sharedBuffersMb,
      },
      {
        key: 'maint' as const,
        label: 'Maintenance',
        detail: 'One index build or VACUUM, plus every autovacuum worker',
        mb: budget.maintenanceReserveMb,
      },
      {
        key: 'work' as const,
        label: 'Sorts and hashes',
        detail: `${formatNumber(busy)} busy connections, 3 × ${formatMemoryApprox(budget.workMemMb)} work_mem each`,
        mb: workMb,
      },
      demandMb > budget.totalMb
        ? {
            key: 'over' as const,
            label: 'More than you have',
            detail: 'The system would swap or kill PostgreSQL',
            mb: demandMb - budget.totalMb,
          }
        : {
            key: 'os' as const,
            label: 'Left for the system',
            detail: 'File cache, other programs, and headroom',
            mb: budget.totalMb - demandMb,
          },
    ].map((row) => ({ ...row, share: row.mb / budget.totalMb })),
  );

  const verdict = $derived.by(() => {
    const worst = formatMemoryApprox(budget.worstCaseMb);
    const free = `${formatMemoryApprox(budget.osMb)} (${formatPercent(budget.osShare)})`;
    if (budget.verdict === 'over') {
      return {
        title: 'Too much for this machine',
        text: `${budget.osMb === 0 ? 'Normal load already needs more memory than it has.' : `Normal load leaves only ${free} free.`} Lower the connection count or add memory before using this.`,
      };
    }
    if (budget.verdict === 'ok') {
      return {
        title: 'Fits comfortably',
        text: `Even with every connection busy at once, the total is ${worst}, which this machine has.`,
      };
    }
    if (budget.worstCaseExceedsRam) {
      return {
        title: 'Fits normal load, not the worst case',
        text: `If every connection sorts at the same moment, PostgreSQL could ask for ${worst}. A connection pooler, or fewer connections, closes that gap.`,
      };
    }
    if (budget.worstCaseOsShare < 0.2) {
      const worstFree = `${formatMemoryApprox(budget.worstCaseOsMb)} (${formatPercent(budget.worstCaseOsShare)})`;
      return {
        title: 'Fits normal load, with little spare in the worst case',
        text: `Normal load leaves ${free} free, but if every connection sorts at the same moment the total is ${worst}, leaving only ${worstFree} for the system. A connection pooler, or fewer connections, gives the system more room.`,
      };
    }
    return {
      title: 'Fits, with little to spare',
      text: `Normal load leaves ${free} free. Fewer connections would give the system more room.`,
    };
  });
</script>

<section class="memory" aria-labelledby="memory-title">
  <div class="memory__head">
    <h2 id="memory-title">Where the {formatMemoryApprox(budget.totalMb)} goes</h2>
    <fieldset class="memory__mode no-print">
      <legend class="visually-hidden">Load to show</legend>
      <div class="segmented">
        <label>
          <input type="radio" name="load" value="sustained" bind:group={mode} />
          <span>Normal load</span>
        </label>
        <label>
          <input type="radio" name="load" value="worst" bind:group={mode} />
          <span>Every connection busy</span>
        </label>
      </div>
    </fieldset>
  </div>

  <div class="memory__body">
    <div>
      <div class="map" class:map--focus={highlighted !== null} aria-hidden="true">
        {#each cells as key, index (index)}
          <span class="cell cell--{key}" class:cell--lit={key === highlighted}></span>
        {/each}
      </div>
      <p class="map__scale">
        Each square is {formatMemoryApprox(Math.round((budget.totalMb / MAP_CELLS) * 10) / 10)} of memory.
      </p>
    </div>

    <div class="memory__side">
      <p class="verdict verdict--{budget.verdict}">
        <strong>{verdict.title}</strong>
        {verdict.text}
      </p>
      <dl class="legend">
        {#each legend as row (row.key)}
          <!-- Hovering only highlights squares; the values are already text. -->
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div
            onmouseenter={() => (highlighted = row.key)}
            onmouseleave={() => (highlighted = null)}
          >
            <dt>
              <span class="swatch cell--{row.key}"></span>
              {row.label}
              <small>{row.detail}</small>
            </dt>
            <dd>{formatMemoryApprox(row.mb)} <small>{formatPercent(row.share)}</small></dd>
          </div>
        {/each}
      </dl>
    </div>
  </div>
</section>

<style>
  .memory__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3) var(--space-6);
    margin-block-end: var(--space-5);
  }

  .memory__mode {
    margin: 0;
    padding: 0;
    border: 0;
    font-size: var(--text-sm);
  }

  .memory__body {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: var(--space-8) var(--space-10);
    align-items: start;
  }

  .map {
    display: grid;
    grid-template-columns: repeat(32, minmax(0, 1fr));
    gap: 3px;
  }

  .cell {
    aspect-ratio: 1;
    border-radius: 1px;
    transition:
      background-color var(--dur-fast) var(--ease),
      opacity var(--dur-fast) var(--ease);
  }

  .cell--sb {
    background: var(--map-sb);
  }
  .cell--maint {
    background: var(--map-maint);
  }
  .cell--work {
    background: var(--map-work);
  }
  .cell--os {
    background: var(--map-os);
  }
  .cell--over {
    border: 2px solid var(--map-over);
  }

  .map--focus .cell:not(.cell--lit) {
    opacity: 0.25;
  }

  .map__scale {
    margin-block-start: var(--space-3);
    font-size: var(--text-xs);
    color: var(--color-ink-soft);
  }

  .memory__side {
    display: grid;
    gap: var(--space-4);
  }

  .verdict {
    max-inline-size: 48ch;
    color: var(--color-ink-soft);
  }

  .verdict strong {
    display: block;
    font-size: var(--text-lg);
    line-height: var(--leading-snug);
  }

  .verdict--ok strong {
    color: var(--color-ok);
  }
  .verdict--tight strong {
    color: var(--color-warn);
  }
  .verdict--over strong {
    color: var(--color-danger);
  }

  .legend > div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-4);
    padding-block: var(--space-2);
    border-block-start: 1px solid var(--color-rule);
  }

  .legend dt {
    position: relative;
    padding-inline-start: 1.5rem;
    font-weight: 500;
  }

  .legend dd {
    font-weight: 600;
    text-align: end;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .legend small {
    font-size: var(--text-xs);
    font-weight: 400;
    color: var(--color-ink-soft);
  }

  .legend dt small {
    display: block;
    line-height: var(--leading-snug);
  }

  .legend dd small {
    display: inline-block;
    min-inline-size: 2.75rem;
  }

  .swatch {
    position: absolute;
    inset-inline-start: 0;
    inset-block-start: 0.35em;
    inline-size: 0.875rem;
    block-size: 0.875rem;
    border-radius: 1px;
  }

  @media (max-width: 58rem) {
    .memory__body {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-6);
    }
  }

  @media (max-width: 34rem) {
    .map {
      gap: 2px;
    }

    .memory__mode,
    .memory__mode .segmented {
      inline-size: 100%;
    }
  }
</style>
