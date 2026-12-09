import { expect, test } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';

const SCREENSHOT_DIR =
  'C:/Users/MSI Laptop/.gemini/antigravity/brain/d2d3997a-cd5d-4c13-9c05-c3b5f902a676/scratch/screenshots';

test.describe('Carbon OS — 8-Space Architecture, Shortest-Path Hive Mind, Analytics & GitHub Sync', () => {
  test('verifies 8-space nav, Timer start prompt, Future Roadmap, Hive Mind click-to-topic, Have Problems filter, Codeforces Analytics & Projects GitHub UI', async ({
    page,
  }) => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

    const consoleErrors: string[] = [];
    const failedApiRequests: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });
    page.on('response', (res) => {
      if (res.url().includes('/api/') && res.status() >= 500) {
        failedApiRequests.push(`${res.status()} ${res.request().method()} ${res.url()}`);
      }
    });

    // 0. MULTI-USER AUTH & ONBOARDING + PWA MANIFEST VERIFICATION
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Sign in to your workspace/i })).toBeVisible();

    // Verify PWA manifest is served cleanly
    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifestJson = await manifestRes.json();
    expect(manifestJson.display).toBe('standalone');

    // Register a brand-new user with the DSA & Interviews template (zero fake demo activity!)
    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.getByPlaceholder('e.g., Alex Mercer').fill('Public User E2E');
    await page.getByPlaceholder('you@example.com').fill(`user-${Date.now()}@carbon.os`);
    await page.getByPlaceholder('Minimum 6 characters').fill('Password123!');
    await page.getByRole('button', { name: /DSA & Interviews/i }).click();
    await page.getByRole('button', { name: /Launch My Workspace/i }).click();

    await expect(page.getByRole('heading', { name: /Compound Mastery/i })).toBeVisible();
    await expect(page.getByText(/0 of 6 concepts mastered/i)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '00-new-user-clean-home.png'), fullPage: false });

    // Verify Sign Out returns to Auth screen, then enter Interactive Demo Workspace for full 8-space tour
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.getByRole('heading', { name: /Sign in to your workspace/i })).toBeVisible();
    await page.getByRole('button', { name: /Try Interactive Demo Workspace/i }).click();

    // 1. HOME OVERVIEW & 3D WEBGL SCROLL CHOREOGRAPHY
    await expect(page.getByTestId('neural-core-webgl-canvas')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Compound Mastery/i })).toBeVisible();
    await expect(page.getByText("Today's Study", { exact: true })).toBeVisible();
    await page.waitForTimeout(1900);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-home-hero.png'), fullPage: false });

    await page.evaluate(() => window.scrollTo({ top: 840, behavior: 'instant' as ScrollBehavior }));
    await page.waitForTimeout(700);
    await expect(page.getByRole('heading', { name: /Three clear priorities/i })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-home-queue.png'), fullPage: false });

    // 2. STUDY TIMER WITH START-PROMPT FLOW & REFRESH PERSISTENCE
    await page.getByRole('link', { name: 'Study Timer & Session Log' }).click();
    await expect(page.getByRole('heading', { name: 'Study Timer & Session Tracker' })).toBeVisible();

    const discardBtn = page.getByRole('button', { name: 'Discard' });
    if (await discardBtn.isVisible()) {
      page.once('dialog', (d) => d.accept());
      await discardBtn.click();
    }

    await page.getByRole('button', { name: 'Stopwatch' }).click();
    await page.getByRole('button', { name: 'Start Session' }).click();

    // Prompt modal must appear asking about the topic or activity!
    const promptDialog = page.getByRole('dialog', { name: /What are you studying right now/i });
    await expect(promptDialog).toBeVisible();
    await promptDialog.locator('select').first().selectOption({ index: 1 });
    await promptDialog
      .getByPlaceholder(/Implementing custom middleware/i)
      .fill('E2E prompt-driven focus verification');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-timer-start-prompt.png'), fullPage: false });

    await promptDialog.getByRole('button', { name: /Begin & Log Stopwatch/i }).click();
    await expect(page.getByRole('button', { name: 'Pause' }).first()).toBeVisible();
    await page.waitForTimeout(1600);

    await page.reload();
    await expect(page.getByRole('button', { name: 'Pause' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Complete & Save Session' }).click();
    await expect(page.getByText('E2E prompt-driven focus verification').first()).toBeVisible();

    // 3. ROADMAP & FUTURE LEARNING BACKLOG
    await page.getByRole('link', { name: 'Learning Roadmap & Future Queue' }).click();
    await expect(page.getByRole('heading', { name: /Learning Roadmap & Future Queue/i })).toBeVisible();
    await page.getByRole('button', { name: /Future Backlog/i }).click();
    await expect(page.getByRole('heading', { name: 'Future Learning Backlog' })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-roadmap-future-backlog.png'), fullPage: false });

    // 4. TOPICS HUB: SHORTEST_PATH() HIVE MIND + CLICK NODE TO OPEN TOPIC + HAVE PROBLEMS FILTER
    await page.getByRole('link', { name: 'Topics & Hive Mind' }).click();
    const hiveCanvas = page.getByTestId('hivemind-canvas');
    await expect(hiveCanvas).toBeVisible();
    await expect(page.getByText('shortest_path()')).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-hivemind-shortest-path.png'), fullPage: false });

    // Switch track pill in top-right (SQL & EF Core Data -> back to ASP.NET & Architecture)
    await page.getByRole('button', { name: /SQL & EF Core Data/i }).click();
    await expect(page.getByText('data_pipeline()')).toBeVisible();
    await page.getByRole('button', { name: /ASP.NET & Architecture/i }).click();
    await expect(page.getByText('shortest_path()')).toBeVisible();

    // Click directly on the `EF Core` node on the canvas (nx: 0.60, ny: 0.43) -> opens Topic 360 Dossier!
    const box = await hiveCanvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(box!.x + box!.width * 0.6, box!.y + box!.height * 0.43);
    const topicDrawer = page.getByRole('dialog', { name: 'Topic 360 Dossier' });
    await expect(topicDrawer).toBeVisible();
    await topicDrawer.getByRole('button', { name: 'Close dossier' }).click();

    // Switch to All Topics & Status Filter -> set a topic to `Have Problems` in 1 click & filter by it
    await page.getByRole('button', { name: /All Topics & Status Filter/i }).click();
    const jwtStatusSelect = page.getByRole('combobox', { name: /Change status for JWT Authentication/i });
    await jwtStatusSelect.selectOption('HaveProblems');
    await page.waitForTimeout(400);

    await page.getByRole('button', { name: /Have Problems \(/i }).click();
    await expect(page.getByRole('button', { name: 'JWT Authentication' })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-topics-have-problems-filter.png'), fullPage: false });

    // 5. ANALYTICS: CODEFORCES HEATMAP + DAILY DESCENDING TOPIC BREAKDOWN + SMART INSIGHTS
    await page.getByRole('link', { name: 'Daily & Monthly Analytics' }).click();
    await expect(page.getByRole('heading', { name: 'Daily & Monthly Analytics' })).toBeVisible();
    await expect(page.getByText(/Daily Topic Breakdown \(Ordered Descending by Time\)/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Smart Focus Insights' })).toBeVisible();
    await expect(page.getByTestId('daily-descending-topics')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-analytics-codeforces-daily.png'), fullPage: false });

    // Verify Monthly Calendar Heatmap toggle works cleanly
    await page.getByRole('button', { name: 'Monthly Calendar' }).click();
    await expect(page.getByText(/Monthly Activity Grid/i)).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-analytics-monthly-grid.png'), fullPage: false });

    // 6. NOTEBOOK & REVIEW UNIFIED SPACES
    await page.getByRole('link', { name: 'Knowledge Notebook & Vault' }).click();
    await expect(page.getByRole('heading', { name: 'Knowledge Journal' })).toBeVisible();
    await page.getByRole('button', { name: /Snippets, Resources & Doubts/i }).click();
    await expect(page.getByRole('heading', { name: /Resource & Knowledge Library/i })).toBeVisible();

    await page.getByRole('link', { name: 'Spaced Review & Practice' }).click();
    await expect(page.getByRole('heading', { name: /Revision & Retention Center/i })).toBeVisible();
    await page.getByRole('button', { name: /Practice, Quizzes & Flashcards/i }).click();
    await expect(page.getByRole('heading', { name: /Practice & Self-Assessment Center/i })).toBeVisible();

    // 7. PROJECTS + GITHUB REPOSITORY SYNC PANEL
    await page.getByRole('link', { name: 'Projects & GitHub Sync' }).click();
    await expect(page.getByRole('heading', { name: /Projects & Coding Practice/i })).toBeVisible();
    await expect(page.getByText('GitHub Repository Sync')).toBeVisible();
    await expect(page.getByRole('button', { name: /Connect & Sync/i })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-projects-github-sync.png'), fullPage: false });

    // 8. GLOBAL FOCUS PILL, SETTINGS GITHUB TOKEN SECTION & MOBILE MENU
    await page.getByRole('button', { name: 'Open focus timer' }).click();
    const focusDrawer = page.getByRole('dialog', { name: 'Global Focus Timer' });
    await expect(focusDrawer).toBeVisible();
    await focusDrawer.getByRole('button', { name: 'Close focus timer' }).click();

    await page.getByRole('link', { name: 'Settings & Backup' }).click();
    await expect(page.getByText('GitHub Integration (Projects Sync)')).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const mobileMenuBtn = page.getByRole('button', { name: 'Open navigation menu' });
    await expect(mobileMenuBtn).toBeVisible();
    await mobileMenuBtn.click();
    const sheet = page.getByRole('dialog', { name: 'Navigation Menu' });
    await expect(sheet.getByRole('link', { name: 'Daily & Monthly Analytics' })).toBeVisible();

    expect(failedApiRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
