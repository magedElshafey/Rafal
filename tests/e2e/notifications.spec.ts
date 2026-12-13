import {writeFile} from "node:fs/promises";
import {test, expect as playwrightExpect} from "@playwright/test";

const expect = playwrightExpect.configure({timeout: 30_000});

test.beforeEach(async ({}, testInfo) => {
  test.skip(!testInfo.config.metadata.notificationMode, "Requires the isolated notification fixture");
});

test("guest isolation, private inbox, authoritative reads and preferences", async ({page, context, request}, testInfo) => {
  test.setTimeout(180_000);
  await context.route("**/*", route => ["localhost","127.0.0.1"].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  const calls = async () => {
    const all: {path:string;method:string;body:string}[] = await (await request.get("http://127.0.0.1:3101/__requests")).json();
    return all.filter(c => c.path.startsWith("/notification"));
  };
  await page.addLocatorHandler(page.getByRole("dialog"), async () => {await page.keyboard.press("Escape");});
  const start = (await calls()).length;
  let cursor = start;
  const budget: Record<string,string[]> = {};
  async function measure(step: string) {
    const all = await calls();
    budget[step] = all.slice(cursor).map(call => call.method + " " + call.path);
    cursor = all.length;
  }
  await page.goto("/sa-en/notifications");
  await expect(page).toHaveURL(/login/);
  expect((await calls()).length).toBe(start);
  const login = (suffix: string) => context.addCookies([{name:"rafal_auth_access_token",value:"synthetic-inbox-"+suffix,domain:"localhost",path:"/"}]);
  await measure("guest direct entry");
  await login("a");
  await context.addCookies([{name:"rafal_store_preference",value:"en-SA",domain:"localhost",path:"/"}]);
  await page.goto("/sa-en/notifications");
  const bell = page.getByRole("link",{name:"Notifications, 3 unread", exact:true});
  await expect(bell).toBeVisible();
  await expect(page.getByRole("link",{name:"Return update 0"})).toHaveAttribute("href", /account\/orders\/RF-10047\?return_id=31#return-31$/);
  expect((await calls()).slice(start).filter(c=>c.path==="/notifications")).toHaveLength(1);
  if (await page.getByRole("dialog").isVisible()) await page.keyboard.press("Escape");
  expect((await calls()).slice(start).filter(c=>c.path==="/notifications/unread-count")).toHaveLength(1);
  await measure("authenticated inbox and shell");
  const beforeFocus = (await calls()).length;
  await page.evaluate(()=>{for(let i=0;i<5;i++)window.dispatchEvent(new Event("focus"));});
  await page.waitForTimeout(400);
  expect((await calls()).length).toBe(beforeFocus);
  await measure("five fresh focus events");
  for(const width of [320,375,390,430,768,1024,1280,1440,1920]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.screenshot({path:testInfo.outputPath("desktop.png")});
  await page.getByRole("button",{name:"Mark as read",exact:true}).first().dblclick();
  await expect(page.getByRole("link",{name:"Notifications, 2 unread"})).toBeVisible();
  expect((await calls()).slice(start).filter(c=>c.method==="PATCH")).toHaveLength(1);
  await measure("individual read");
  await page.getByRole("link",{name:"Next",exact:true}).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText("Return update 2")).toBeVisible();
  await measure("page two");
  await page.goBack();
  await expect(page.getByText("Return update 0")).toBeVisible();
  await expect(page.getByText("Unread",{exact:true})).toHaveCount(1);
  await measure("back to page one");
  await page.getByRole("button",{name:"Mark all as read"}).click();
  await expect(page.getByRole("link",{name:"Notifications, 0 unread"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Mark all as read"})).toBeDisabled();
  expect((await calls()).filter(c=>c.method==="POST")).toHaveLength(1);
  await measure("bulk read");
  await page.getByRole("link",{name:"Notification settings"}).click();
  const toggle = page.getByRole("switch",{name:"Order updates",exact:true});
  await expect(toggle).toBeChecked();
  await measure("open preferences");
  await toggle.focus();
  await page.keyboard.press("Space");
  await page.getByRole("button",{name:"Save preferences"}).click();
  await expect(page.getByText("Preferences saved.")).toBeVisible();
  await measure("save preferences");
  await writeFile(testInfo.outputPath("request-budget.json"), JSON.stringify(budget,null,2));
  await page.reload();
  await expect(toggle).not.toBeChecked();
  const writes=(await calls()).slice(start).filter(c=>c.method==="PUT");
  expect(writes).toHaveLength(1);
  expect(JSON.parse(writes[0].body)).toEqual({preferences:{order_status:false,promotional_offer:false,account_security:true,wishlist_low_stock:true}});
  await context.addCookies([{name:"rafal_store_preference",value:"ar-SA",domain:"localhost",path:"/"}]);
  await page.goto("/sa-ar/notifications");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.setViewportSize({width:320,height:700});
  await expect(page.locator("html")).toHaveAttribute("dir","rtl");
  await expect(page.getByText("طلب الإرجاع 0")).toBeVisible();
  await page.screenshot({path:testInfo.outputPath("mobile-ar.png")});
  await expect(page.getByRole("link",{name:/الإشعارات،/})).toBeVisible();
  await login("b");
  await page.evaluate(()=>{window.dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true}));window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}));});
  await expect(page.getByText("طلب الإرجاع 0")).toHaveCount(0);
  await expect(page.getByRole("link",{name:/الإشعارات،/})).toBeVisible();
  await page.goto("/sa-en/notifications");
  await expect(page.getByText("You have no notifications yet.")).toBeVisible();
  await login("a");
  await context.addCookies([{name:"rafal_store_preference",value:"en-AE",domain:"localhost",path:"/"}]);
  await page.goto("/ae-en/notifications");
  await expect(page.getByRole("link",{name:"Notifications, 3 unread"})).toBeVisible();
  await expect(page).toHaveURL(/ae-en\/notifications/);
  await testInfo.attach("notification-requests",{body:JSON.stringify((await calls()).slice(start).map(c=>[c.method,c.path])),contentType:"application/json"});
});

test("contract and mutation failures protect customer choices and keep navigation usable", async ({page,context,request}) => {
  test.setTimeout(150_000);
  await context.addCookies([{name:"rafal_store_preference",value:"en-SA",domain:"localhost",path:"/"}]);
  async function open(scenario: string, path: string) {
    await context.addCookies([{name:"rafal_auth_access_token",value:"synthetic-inbox-a-"+scenario,domain:"localhost",path:"/"}]);
    await page.goto("/sa-en"+path);
  }
  await open("badprefs","/account/settings");
  await expect(page.getByText("Notification preferences could not be loaded.")).toBeVisible();
  await expect(page.getByRole("button",{name:"Save preferences"})).toHaveCount(0);
  await open("rejectsave","/account/settings");
  const order = page.getByRole("switch",{name:"Order updates",exact:true});
  await order.click();
  await page.getByRole("button",{name:"Save preferences"}).click();
  await expect(page.getByText("Changes could not be confirmed.",{exact:false})).toBeVisible();
  await expect(order).not.toBeChecked();
  await open("failed","/notifications?page=2");
  await expect(page.getByText("We could not load this page of notifications.")).toBeVisible();
  await expect(page.getByRole("button",{name:"Try again"})).toBeEnabled();
  await open("missing","/notifications");
  const single = page.getByRole("button",{name:"Mark as read",exact:true}).first();
  await single.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("We could not confirm this notification was marked as read.")).toBeVisible();
  await expect(single).toBeEnabled();
  await expect(page.getByRole("link",{name:"Notifications, 3 unread"})).toBeVisible();
  const dest = page.getByRole("link",{name:"Return update 0"});
  // Next must leave a modified click to the browser. Observe the event after
  // React's root handler, then suppress the test browser's default tab launch.
  const native = await dest.evaluate(anchor => {
    let handled = true;
    document.addEventListener("click", event => {handled=event.defaultPrevented; event.preventDefault();}, {once:true});
    anchor.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,ctrlKey:true}));
    return !handled;
  });
  expect(native).toBe(true);
  await dest.click();
  await expect(page).toHaveURL(/account\/orders\/RF-10047/);
  await page.goBack();
  await expect(page).toHaveURL(/notifications$/);
  const audit = await (await request.get("http://127.0.0.1:3101/__requests")).json() as {path:string;method:string}[];
  expect(audit.some(call=>call.method==="PATCH")).toBe(true);
});

test("late replies cannot restore private rows after logout in a sibling tab", async ({page,context}) => {
  test.setTimeout(120_000);
  await context.addCookies([
    {name:"rafal_auth_access_token",value:"synthetic-inbox-a-slow",domain:"localhost",path:"/"},
    {name:"rafal_store_preference",value:"en-SA",domain:"localhost",path:"/"}
  ]);
  await page.goto("/sa-en/notifications");
  await expect(page.getByRole("link",{name:"Notifications, 3 unread"})).toBeVisible();
  await expect(page.getByText("Return update 0")).toBeVisible();
  const settings = await context.newPage();
  await settings.goto("/sa-en/account/settings");
  // Hold a completed A response at the browser boundary until after sign-out.
  let release!: () => void;
  const hold = new Promise<void>(resolve => {release=resolve;});
  let captured!: () => void;
  const held = new Promise<void>(resolve => {captured=resolve;});
  await page.route("**/notifications*",async route=>{
    if(route.request().method()!=="POST") return route.continue();
    const response=await route.fetch();
    captured();
    await hold;
    await route.fulfill({response}).catch(()=>{});
  }, {times:1});
  await page.evaluate(()=>{const channel = new BroadcastChannel("rafal-notifications"); channel.postMessage("read"); channel.close();});
  await held;
  await settings.getByRole("button",{name:/log out|logout|sign out/i}).last().click();
  await expect(settings).toHaveURL(/login/);
  await context.addCookies([{name:"rafal_auth_access_token",value:"synthetic-inbox-b",domain:"localhost",path:"/"}]);
  release();
  await expect(page.getByText("Return update 0")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("You have no notifications yet.")).toBeVisible();
});

test("background failure preserves rows, retry recovers and expired sessions return to login", async ({page,context}) => {
  await context.addCookies([
    {name:"rafal_auth_access_token",value:"synthetic-inbox-a-refresh",domain:"localhost",path:"/"},
    {name:"rafal_store_preference",value:"en-SA",domain:"localhost",path:"/"}
  ]);
  await page.goto("/sa-en/notifications");
  await expect(page.getByRole("link",{name:"Notifications, 3 unread"})).toBeVisible();
  await page.evaluate(()=>{const channel = new BroadcastChannel("rafal-notifications"); channel.postMessage("read"); channel.close();});
  await expect(page.getByText("Updates are unavailable.",{exact:false})).toBeVisible();
  await expect(page.getByText("Return update 0")).toBeVisible();
  await page.getByRole("button",{name:"Try again"}).click();
  await expect(page.getByText("Updates are unavailable.",{exact:false})).toHaveCount(0);
  await context.addCookies([{name:"rafal_auth_access_token",value:"synthetic-inbox-expired",domain:"localhost",path:"/"}]);
  await page.getByRole("button",{name:"Mark all as read"}).click();
  await expect(page).toHaveURL(/login/);
  await expect(page.getByText("Return update 0")).toHaveCount(0);
});

test("loading geometry, keyboard focus and single/bulk exclusion", async ({page,context,request}) => {
  test.setTimeout(120_000);
  await context.addCookies([
    {name:"rafal_auth_access_token",value:"synthetic-inbox-a-slow",domain:"localhost",path:"/"},
    {name:"rafal_store_preference",value:"en-SA",domain:"localhost",path:"/"}
  ]);
  await page.setViewportSize({width:390,height:780});
  await page.goto("/sa-en/notifications",{waitUntil:"commit"});
  const skeleton = page.getByLabel("Loading notifications").locator("li").first();
  await expect(skeleton).toBeVisible();
  await expect(skeleton).toHaveCSS("display","flex");
  const preview=await skeleton.boundingBox();
  const first=page.getByRole("main").getByRole("listitem").first();
  await expect(page.getByRole("link",{name:"Notifications, 3 unread"})).toBeVisible();
  const final=await first.boundingBox();
  expect(final?.width).toBe(preview?.width);
  expect(final?.x).toBe(preview?.x);
  expect(await first.locator("a button,button a,a a").count()).toBe(0);
  await page.evaluate(()=>{document.body.style.zoom="2";});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.evaluate(()=>{document.body.style.zoom="1";});
  const action=page.getByRole("button",{name:"Mark as read",exact:true}).first();
  await action.focus();
  await expect(action).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button",{name:"Mark all as read"})).toBeDisabled();
  await expect(page.getByRole("link",{name:"Notifications, 2 unread"})).toBeVisible();
  const calls=await (await request.get("http://127.0.0.1:3101/__requests")).json() as {path:string;method:string}[];
  expect(calls.some(call=>call.method==="PATCH")).toBe(true);
});

const upstream = "http://127.0.0.1:3101";
function scenarioCookies(scenario: string) {
  return [
    {name:"rafal_auth_access_token",value:"synthetic-inbox-a-"+scenario,domain:"localhost",path:"/"},
    {name:"rafal_store_preference",value:"en-SA",domain:"localhost",path:"/"}
  ];
}
function fixtureHeaders(scenario: string) {
  return {Authorization:"Bearer synthetic-inbox-a-"+scenario,"X-Country":"SA"};
}

test("preference conflict preserves the other device's edit on explicit retry", async ({page,context,request}) => {
  await context.addCookies(scenarioCookies("conflict"));
  await page.goto("/sa-en/account/settings");
  const order = page.getByRole("switch",{name:"Order updates"});
  const offers = page.getByRole("switch",{name:"Promotional offers"});
  const save = page.getByRole("button",{name:"Save preferences"});
  await expect(order).toBeChecked();
  await order.click();
  const preferences = {order_status:true,promotional_offer:true,account_security:true,wishlist_low_stock:true};
  expect((await request.put(upstream+"/notification-preferences",{headers:fixtureHeaders("conflict"),data:{preferences}})).ok()).toBe(true);
  const writes = async () => ((await (await request.get(upstream+"/__requests")).json()) as {method:string;path:string;body:string}[])
    .filter(call=>call.path==="/notification-preferences" && call.method==="PUT");
  const before = (await writes()).length;
  await save.click();
  await expect(page.getByText(/Your preferences changed on another device/)).toBeVisible();
  await expect(order).not.toBeChecked();
  await expect(offers).toBeChecked();
  expect(await writes()).toHaveLength(before);
  await save.click();
  await expect(save).toBeDisabled();
  await expect.poll(async ()=>(await writes()).length).toBe(before+1);
  expect(JSON.parse((await writes()).at(-1)!.body)).toEqual({preferences:{...preferences,order_status:false}});
  await page.reload();
  await expect(offers).toBeChecked();
  await expect(order).not.toBeChecked();
});

test("visibility restore during a pending mark reconciles the authorized page once",async ({page,context,request})=>{
  await context.addCookies(scenarioCookies("visibility"));
  await page.goto("/sa-en/notifications");
  await expect(page.getByRole("link",{name:"Notifications, 3 unread"})).toBeVisible();
  const calls = async () => (await (await request.get(upstream+"/__requests")).json()) as {method:string;path:string}[];
  const before = (await calls()).length;
  let release!:()=>void, captured!:()=>void;
  const hold = new Promise<void>(resolve=>{release=resolve;});
  const started = new Promise<void>(resolve=>{captured=resolve;});
  await page.route("**/notifications*",async route=>{
    if(route.request().method()!=="POST") return route.continue();
    captured(); await hold; await route.continue();
  },{times:1});
  await page.getByRole("button",{name:"Mark as read",exact:true}).first().click();
  try {
    await started;
    await page.evaluate(()=>{Object.defineProperty(document,"visibilityState",{configurable:true,value:"hidden"});document.dispatchEvent(new Event("visibilitychange"));});
    await expect(page.getByText("Return update 0")).toHaveCount(0);
    await page.evaluate(()=>{Reflect.deleteProperty(document,"visibilityState");document.dispatchEvent(new Event("visibilitychange"));});
    await expect(page.getByText("Return update 0")).toHaveCount(0);
  } finally {release();}
  await expect(page.getByText("Return update 0")).toBeVisible();
  await expect(page.getByRole("link",{name:"Notifications, 2 unread"})).toBeVisible();
  await expect(page.getByText("Unread",{exact:true})).toHaveCount(1);
  const after=(await calls()).slice(before);
  expect(after.filter(c=>c.method==="PATCH")).toHaveLength(1);
  expect(after.filter(c=>c.path==="/notifications" && c.method==="GET")).toHaveLength(1);
});

test("bulk action becomes available for a new unread on another page",async ({page,context,request})=>{
  await context.addCookies(scenarioCookies("offpage"));
  await page.goto("/sa-en/notifications?page=2");
  const bulk=page.getByRole("button",{name:"Mark all as read"});
  await expect(page.getByRole("link",{name:"Notifications, 3 unread"})).toBeVisible();
  await bulk.click();
  await expect(page.getByRole("link",{name:"Notifications, 0 unread"})).toBeVisible();
  await expect(bulk).toBeDisabled();
  expect((await request.post(upstream+"/notifications/fixture-arrival",{headers:fixtureHeaders("offpage")})).ok()).toBe(true);
  await page.evaluate(()=>{const channel=new BroadcastChannel("rafal-notifications");channel.postMessage("read");channel.close();});
  await expect(page.getByRole("link",{name:/Notifications, 1 unread/})).toBeVisible();
  await expect(page.getByText("Unread",{exact:true})).toHaveCount(0);
  await expect(bulk).toBeEnabled();
  await bulk.click();
  await expect(page.getByRole("link",{name:"Notifications, 0 unread"})).toBeVisible();
  await expect(bulk).toBeDisabled();
});
