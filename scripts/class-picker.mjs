import { CompendiumIndex } from "../../../systems/projectfu/module/ui/compendium/compendium-index.mjs";

const PICKER_TEMPLATE = "modules/fabula-mobile-sheet/templates/picker.hbs";

function itemKey(item) {
  return item.system?.fuid || game.projectfu.util.slugify(item.name);
}

function classNames(actor) {
  const names = new Map();
  for (const item of actor.itemTypes.class ?? []) {
    names.set(game.projectfu.util.slugify(itemKey(item)), item.name);
    names.set(game.projectfu.util.slugify(item.name), item.name);
  }
  return names;
}

function classReferences(item) {
  const explicit = item.system?.class?.value;
  if (explicit) return explicit.split(",");
  if (item.type !== "classFeature" && item.type !== "optionalFeature") return [];

  // ProjectFU indexes the class from either its legacy or current feature subtype.
  const subtype = featureSubtype(item);
  const { metadata } = CompendiumIndex.instance.patchEntryData({
    type: item.type,
    system: { featureType: subtype, data: { type: subtype } },
  });
  return (metadata.class ?? item.metadata?.class)?.split(",") ?? [];
}

function matchingClasses(references, classes) {
  const names = references.map((name) => classes.get(game.projectfu.util.slugify(name)));
  return [...new Set(names.filter(Boolean))];
}

function featureSubtype(item) {
  return item.system?.featureType ?? item.system?.optionalType ?? item.system?.data?.type;
}

function isAvailable(item, actor, { types, subtype }, classes) {
  if (!types.includes(item.type) || (subtype && subtype !== featureSubtype(item))) return false;
  if ((actor.itemTypes[item.type] ?? []).some((owned) => itemKey(owned) === itemKey(item))) return false;

  const references = classReferences(item);
  return (item.type !== "skill" && !references.length) || matchingClasses(references, classes).length > 0;
}

async function getChoices(actor, scope, classes) {
  const indexed = await CompendiumIndex.instance.getItems();
  const compendium = scope.types.flatMap((type) => indexed[type] ?? []);
  const visibleEntries = compendium.filter((item) => game.packs.get(item.pack)?.visible);
  const featurePacks = new Set(visibleEntries
    .filter(({ type }) => type === "classFeature" || type === "optionalFeature")
    .map(({ pack }) => pack));
  const featureIndexes = new Map(await Promise.all([...featurePacks].map(async (key) => [
    key,
    await game.packs.get(key).getIndex({
      fields: ["system.featureType", "system.optionalType", "system.data.type", "system.class.value", "system.fuid"],
    }),
  ])));
  const sources = visibleEntries.map((entry) => {
    const pack = game.packs.get(entry.pack);
    const uuid = entry.uuid ?? pack.getUuid(entry._id);
    const item = featureIndexes.get(entry.pack)?.get(entry._id) ?? entry;
    return { item, uuid, source: pack.title };
  });
  for (const item of game.items.filter((item) => scope.types.includes(item.type) && item.visible)) {
    sources.push({ item, uuid: item.uuid, source: game.i18n.localize("FUMobile.WorldItems") });
  }

  return sources.filter(({ item }) => item && isAvailable(item, actor, scope, classes)).map(({ item, uuid, source }) => ({
    uuid,
    name: item.name,
    img: item.img,
    details: [
      ...matchingClasses(classReferences(item), classes),
      scope.types.length > 1 ? game.i18n.localize(CONFIG.Item.typeLabels[item.type]) : "",
      source,
    ].filter(Boolean).join(" · "),
  })).sort((a, b) => a.name.localeCompare(b.name) || a.details.localeCompare(b.details));
}

function attachSearch(_event, dialog) {
  const html = dialog.element;
  const input = html.querySelector("[data-mobile-search]");
  if (!input) return;
  const noMatches = html.querySelector("[data-mobile-no-matches]");
  const add = html.querySelector('button[data-action="add"]');
  const rows = [...html.querySelectorAll("[data-mobile-choice]")];

  function filter() {
    const query = input.value.trim().toLocaleLowerCase();
    let count = 0;
    for (const row of rows) {
      row.hidden = !row.textContent.toLocaleLowerCase().includes(query);
      const radio = row.querySelector("input[type=radio]");
      if (row.hidden) radio.checked = false;
      else count++;
    }
    noMatches.hidden = count > 0;
    if (add) add.disabled = !html.querySelector('input[name="choice"]:checked');
  }

  input.addEventListener("input", filter);
  html.addEventListener("change", (event) => {
    if (event.target.name === "choice" && add) add.disabled = false;
  });
  if (add) add.disabled = true;
}

export async function chooseItem(actor, scope) {
  const classes = classNames(actor);
  const needsClass = scope.types[0] === "skill" && !classes.size;
  const choices = needsClass ? [] : await getChoices(actor, scope, classes);
  const localize = (key) => game.i18n.localize(`FUMobile.${key}`);
  const buttons = [
    { action: "custom", label: localize("CreateCustom") },
    { action: "cancel", label: game.i18n.localize("Cancel") },
  ];
  if (choices.length) {
    buttons.unshift({
      action: "add",
      label: game.i18n.localize("FU.Add"),
      icon: "fa-solid fa-plus",
      callback: (_event, button) => button.form?.elements.namedItem("choice")?.value || null,
    });
  }

  return foundry.applications.api.DialogV2.wait({
    classes: ["fu-mobile-picker"],
    window: { title: localize(scope.title) },
    position: { width: 490 },
    modal: true,
    rejectClose: false,
    buttons,
    render: attachSearch,
    content: await foundry.applications.handlebars.renderTemplate(PICKER_TEMPLATE, {
      choices,
      emptyMessage: localize(needsClass ? "AddClassFirst" : "NoChoices"),
    }),
  });
}

export async function addItem(actor, scope, uuid) {
  const item = await foundry.utils.fromUuid(uuid);
  if (!item || !isAvailable(item, actor, scope, classNames(actor))) {
    ui.notifications.warn("FUMobile.Unavailable", { localize: true });
    return;
  }
  await actor.createEmbeddedDocuments("Item", [item.toObject()]);
}
