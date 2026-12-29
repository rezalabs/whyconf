<script lang="ts">
  import { onMount } from 'svelte';
  import ThemeToggle from './components/ThemeToggle.svelte';
  import { formatDate } from './lib/model/format';
  import {
    COPYRIGHT_HOLDER,
    COPYRIGHT_YEAR,
    INSPIRATION_URL,
    LICENSE_NAME,
    PUBLISHER_URL,
    REPO_URL,
    SITE_NAME,
    SITE_TITLE,
    SUPPORT_URL,
    lastUpdated,
    staticFile,
  } from './lib/model/meta';
  import { followLink, pathFor, route, startRouter, tuneSearch } from './lib/router';
  import MethodPage from './routes/MethodPage.svelte';
  import TunePage from './routes/TunePage.svelte';

  onMount(() => startRouter());

  const titles = {
    tune: SITE_TITLE,
    method: `Method: ${SITE_NAME}`,
    missing: `Page not found: ${SITE_NAME}`,
  };

  $effect(() => {
    document.title = titles[$route];
  });

  const links = [
    { target: 'tune', label: 'Configure' },
    { target: 'method', label: 'Method' },
  ] as const;
</script>

<a class="skip-link" href="#main">Skip to content</a>

<header class="top no-print">
  <div class="page top__inner">
    <a
      class="brand"
      href={pathFor('tune', $tuneSearch)}
      onclick={(event) => followLink(event, 'tune')}>{SITE_NAME}</a
    >
    <nav aria-label="Main">
      {#each links as { target, label } (target)}
        <a
          href={pathFor(target, $tuneSearch)}
          aria-current={$route === target ? 'page' : undefined}
          onclick={(event) => followLink(event, target)}>{label}</a
        >
      {/each}
    </nav>
    <ThemeToggle />
  </div>
</header>

<main id="main" tabindex="-1">
  {#if $route === 'method'}
    <MethodPage />
  {:else if $route === 'missing'}
    <div class="page missing">
      <h1>There is no page at this address</h1>
      <p>
        <a href={pathFor('tune')} onclick={(event) => followLink(event, 'tune')}
          >Configure a PostgreSQL server</a
        >
        instead.
      </p>
    </div>
  {:else}
    <TunePage />
  {/if}
</main>

<footer class="page footer">
  <p>
    © {COPYRIGHT_YEAR} <a href={PUBLISHER_URL}>{COPYRIGHT_HOLDER}</a>. Site built
    <time datetime={lastUpdated()}>{formatDate(lastUpdated())}</time>. Inspired by and partly
    derived from <a href={INSPIRATION_URL}>PGTune</a>, which is MIT licensed.
  </p>
  <nav class="no-print" aria-label="Project links">
    <a href={staticFile('LICENSE.txt')}>{LICENSE_NAME} license</a>
    <a href={staticFile('third-party-notices.txt')}>Third-party notices</a>
    <a href={REPO_URL}>Source on GitHub</a>
    <a href={SUPPORT_URL}>Support on Ko-fi</a>
  </nav>
</footer>

<style>
  .top {
    background: var(--color-band);
  }

  .top__inner {
    display: flex;
    align-items: center;
    gap: var(--space-4) var(--space-8);
    min-block-size: 4rem;
  }

  .brand {
    font-family: var(--font-mono);
    font-size: 1.375rem;
    font-weight: 700;
    letter-spacing: -0.03em;
    color: var(--color-ink);
    text-decoration: none;
  }

  .top nav {
    display: flex;
    gap: var(--space-5);
    margin-inline-end: auto;
  }

  .top nav a {
    padding-block: var(--space-2);
    color: var(--color-ink);
    text-decoration: none;
  }

  .top nav a:hover {
    text-decoration: underline;
  }

  .top nav a[aria-current] {
    font-weight: 600;
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 0.35em;
  }

  main:focus {
    outline: none;
  }

  .missing {
    display: grid;
    gap: var(--space-4);
    padding-block: var(--space-16);
  }

  .footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--space-3) var(--space-8);
    margin-block-start: var(--space-16);
    padding-block: var(--space-6) var(--space-10);
    border-block-start: 1px solid var(--color-rule);
    font-size: var(--text-xs);
    color: var(--color-ink-soft);
  }

  .footer nav {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-5);
  }

  @media (max-width: 34rem) {
    .top__inner {
      gap: var(--space-4);
    }

    .top nav {
      gap: var(--space-4);
    }
  }
</style>
