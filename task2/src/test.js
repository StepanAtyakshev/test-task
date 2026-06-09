const puppeteer = require("puppeteer");

const SEARCH_TEXT = "транспортир";
const PRODUCT_LIMIT = 10;
const RESULT_PDF_PATH = "/usr/src/app/src/wb_transportiry.pdf";
const ANTIBOT_SCREENSHOT_PATH = "/usr/src/app/src/wb_antibot.png";

const SEARCH_SELECTOR = "#searchInput";
const PRODUCT_SELECTOR = ".product-card";
const PRICE_SELECTOR = ".price__lower-price";
const SORT_BUTTON_SELECTOR = ".dropdown-filter__btn--sorter";
const SORT_ITEM_SELECTOR = ".dropdown-filter__item";
const SORT_TEXT = "По возрастанию цены";

const ANTIBOT_WORDS = [
  "подозрительная активность",
  "проверка безопасности",
  "подтвердите",
  "вы не робот",
  "доступ ограничен",
  "капча",
  "captcha",
  "robot",
  "blocked",
  "security check",
  "access denied",
  "forbidden",
  "too many requests",
  "cloudflare",
  "ddos-guard",
];

async function main() {
  const browser = await puppeteer.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--window-size=1920,1080",
    ],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    await page.goto("https://www.wildberries.ru/", { waitUntil: "domcontentloaded" });
    await checkAntiBot(page);
    await page.keyboard.press("Escape");

    await waitForSearchInput(page);
    await page.click(SEARCH_SELECTOR);
    await page.keyboard.type(SEARCH_TEXT);
    await page.keyboard.press("Enter");

    await page.waitForNavigation({ waitUntil: "domcontentloaded" }).catch(() => {});
    await checkAntiBot(page);
    await waitForProducts(page);

    const firstProductText = await page.evaluate((productSelector) => {
      return document.querySelector(productSelector)?.innerText.trim() || "";
    }, PRODUCT_SELECTOR);

    await page.waitForSelector(SORT_BUTTON_SELECTOR, { visible: true });
    await page.click(SORT_BUTTON_SELECTOR);

    await page.waitForSelector(SORT_ITEM_SELECTOR, { visible: true, timeout: 10000 });

    await page.evaluate(
      (sortItemSelector, sortText) => {
        const items = Array.from(document.querySelectorAll(sortItemSelector));
        const item = items.find((element) => element.innerText.includes(sortText));

        if (!item) {
          throw new Error("Сортировка не найдена");
        }

        item.click();
      },
      SORT_ITEM_SELECTOR,
      SORT_TEXT,
    );

    await page.waitForFunction(
      (oldText, productSelector) => {
        const newText = document.querySelector(productSelector)?.innerText.trim() || "";
        return newText && newText !== oldText;
      },
      { timeout: 60000 },
      firstProductText,
      PRODUCT_SELECTOR,
    );
    await checkAntiBot(page);
    await waitForProducts(page);

    await page.evaluate(() => window.scrollTo(0, 1200));
    await waitForProducts(page);

    const products = await page.evaluate(
      (limit, productSelector, priceSelector) => {
        const cards = Array.from(document.querySelectorAll(productSelector));

        return cards.slice(0, limit).map((card, index) => {
          const brand = card.querySelector(".product-card__brand");
          const name = card.querySelector(".product-card__name");
          const price = card.querySelector(priceSelector);
          const priceText = cleanText(price);
          const fullName = `${cleanText(brand)} ${cleanText(name)}`.trim();

          return {
            number: index + 1,
            name: fullName || "Название не найдено",
            price: priceText || "Цена не найдена",
            priceNumber: Number(priceText.replace(/\D/g, "")),
          };
        });

        function cleanText(element) {
          return element ? element.innerText.replace(/\s+/g, " ").trim() : "";
        }
      },
      PRODUCT_LIMIT,
      PRODUCT_SELECTOR,
      PRICE_SELECTOR,
    );

    checkSort(products);
    console.table(products);

    const rows = products.map((product) => `
      <tr>
        <td>${product.number}</td>
        <td>${escapeHtml(product.name)}</td>
        <td>${escapeHtml(product.price)}</td>
      </tr>
    `).join("");

    const pdfPage = await browser.newPage();
    await pdfPage.setContent(`
      <!DOCTYPE html>
      <html lang="ru">
      <head>
        <meta charset="UTF-8" />
        <title>Wildberries test result</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 30px; }
          h1 { font-size: 24px; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #999; padding: 8px; text-align: left; font-size: 14px; }
          th { background: #eee; }
        </style>
      </head>
      <body>
        <h1>Первые ${PRODUCT_LIMIT} транспортиров на Wildberries по возрастанию цены</h1>
        <table>
          <tr>
            <th>№</th>
            <th>Название</th>
            <th>Цена</th>
          </tr>
          ${rows}
        </table>
      </body>
      </html>
    `);

    await pdfPage.pdf({
      path: RESULT_PDF_PATH,
      format: "A4",
      printBackground: true,
    });

    console.log(`PDF создан: ${RESULT_PDF_PATH}`);
  } finally {
    await browser.close();
  }
}

async function waitForSearchInput(page) {
  try {
    await page.waitForSelector(SEARCH_SELECTOR, { visible: true, timeout: 30000 });
  } catch (error) {
    await checkAntiBot(page);

    await page.screenshot({
      path: ANTIBOT_SCREENSHOT_PATH,
      fullPage: true,
    });

    throw new Error("Поле поиска не найдено");
  }
}

async function waitForProducts(page) {
  await page.waitForFunction(
    (limit, productSelector, priceSelector) => {
      const cards = Array.from(document.querySelectorAll(productSelector));
      const cardsWithPrice = cards.filter((card) => {
        const price = card.querySelector(priceSelector);
        return price && /\d/.test(price.innerText);
      });

      return cardsWithPrice.length >= limit;
    },
    { timeout: 60000 },
    PRODUCT_LIMIT,
    PRODUCT_SELECTOR,
    PRICE_SELECTOR,
  );
}

function checkSort(products) {
  for (const product of products) {
    if (!product.priceNumber) {
      throw new Error("Цена не прочитана");
    }
  }

  for (let i = 1; i < products.length; i++) {
    if (products[i - 1].priceNumber > products[i].priceNumber) {
      throw new Error("Сортировка не сработала");
    }
  }
}

async function checkAntiBot(page) {
  const found = await page.evaluate((antiBotWords) => {
    const text = `${document.body.innerText} ${document.title} ${location.href}`.toLowerCase();
    return antiBotWords.some((word) => text.includes(word));
  }, ANTIBOT_WORDS);

  if (!found) return;

  await page.screenshot({
    path: ANTIBOT_SCREENSHOT_PATH,
    fullPage: true,
  });

  throw new Error("Wildberries заблокировал запрос");
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

main().catch((error) => {
  console.error("Ошибка:");
  console.error(error);
  process.exit(1);
});
