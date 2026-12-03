import { expect, test } from "@playwright/test";
import { copy } from "../lib/copy";

// Mock state lives in the page. Move between screens with links, never page.goto, or the state resets.
test("90 second demo path in mock mode", async ({ page }) => {
  await page.goto("/");

  // Start screen: CREEM preset and estimate
  await page.getByRole("button", { name: copy.start.presets.creem, exact: true }).click();
  await expect(page.getByText(/^Estimate: \d+ to \d+ credits$/)).toBeVisible();

  // Start the run and watch the stream
  await page.getByRole("button", { name: copy.start.startButton }).click();
  await expect(page).toHaveURL(/\/c\/[^/]+$/);
  await expect(page.getByText(copy.campaign.stream.open)).toBeVisible({ timeout: 15_000 });

  // Counters rise
  const tile = page.getByText(new RegExp(`^${copy.run.counters.creditsSpent}: \\d`));
  const read = async () => Number(((await tile.innerText()).match(/\d[\d,]*/g) ?? ["0"]).pop()!.replace(/,/g, ""));
  await expect.poll(read, { timeout: 30_000 }).toBeGreaterThan(0);

  // The 402 dialog opens, pay with Simulate payment
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: 60_000 });
  await expect(dialog.getByText("Top up to keep the run going")).toBeVisible();
  await dialog.getByRole("button", { name: "Simulate payment" }).click();
  await expect(dialog).toBeHidden({ timeout: 15_000 });

  // The run resumes and reaches done
  await expect(page.getByText(copy.campaign.stream.done, { exact: true })).toBeVisible({ timeout: 60_000 });

  // ROI panel shows credits spent
  const roi = page.getByRole("region", { name: copy.roi.title });
  await expect(roi.getByText(copy.roi.creditsSpent)).toBeVisible();

  // Competitors: price increase with before and after dates
  await page.getByRole("navigation", { name: "Campaign" }).getByRole("link", { name: copy.campaign.tabs.competitors, exact: true }).click();
  await expect(page.getByText(copy.competitors.triggerTypes.price_increase).first()).toBeVisible();
  await expect(page.getByText("Before", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("After", { exact: true }).first()).toBeVisible();
  expect(await page.locator("time[datetime]").count()).toBeGreaterThanOrEqual(2);

  // Prospects: open a drawer, see evidence with a date and a link
  await page.getByRole("navigation", { name: "Campaign" }).getByRole("link", { name: copy.campaign.tabs.prospects, exact: true }).click();
  await expect(page).toHaveURL(/\/prospects$/);
  await page.locator("tbody tr[role=button]").first().click();
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByText(copy.prospects.drawer.evidence, { exact: true })).toBeVisible();
  await expect(drawer.getByRole("link", { name: copy.prospects.drawer.openSource }).first()).toHaveAttribute(
    "href",
    /^https?:\/\//,
  );
  await expect(drawer.getByText(/\b20\d{2}\b/).first()).toBeVisible();
  await page.keyboard.press("Escape");

  // Outreach: approve one passing draft
  await page.getByRole("navigation", { name: "Campaign" }).getByRole("link", { name: copy.campaign.tabs.outreach, exact: true }).click();
  const approve = page.getByRole("button", { name: copy.outreach.approve, exact: true }).and(page.locator(":enabled")).first();
  await expect(approve).toBeVisible();
  await approve.click();
  await expect(page.getByText(copy.outreach.queued).first()).toBeVisible();

  // Wallet: refund row and top up row
  await page.getByRole("link", { name: copy.outreach.openWallet, exact: true }).click();
  await expect(page.getByRole("heading", { name: copy.wallet.ledgerTitle })).toBeVisible();
  await expect(page.getByRole("cell", { name: copy.wallet.ledgerKinds.refund, exact: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: copy.wallet.ledgerKinds.topup, exact: true }).first()).toBeVisible();
});
