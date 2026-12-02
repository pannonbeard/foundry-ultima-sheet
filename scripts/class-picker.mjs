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

function matchingClasses(item, classes) {
  const references = item.system?.class?.value?.split(",") ?? [];
  const names = references.map((name) => classes.get(game.projectfu.util.slugify(name)));
  return [...new Set(names.filter(Boolean))];
}

function isAvailable(item, actor, type, classes) {
  if (item.type !== type) return false;
  if ((actor.itemTypes[type] ?? []).some((owned) => itemKey(owned) === itemKey(item))) return false;
  return type === "class" || matchingClasses(item, classes).length > 0;
}

async function getChoices(actor, type, classes) {
  const compendium = await CompendiumIndex.instance.getItemsOfType(type);
  const items = [
    ...game.items.filter((item) => item.type === type && item.visible),
    ...compendium.filter((item) => game.packs.get(item.pack)?.visible),
  ];
  return items.filter((item) => isAvailable(item, actor, type, classes)).map((item) => ({
    uuid: item.uuid ?? game.packs.get(item.pack).getUuid(item._id),
    name: item.name,
    img: item.img,
    className: type === "skill" ? matchingClasses(item, classes).join(", ") : "",
    source: item.pack ? game.packs.get(item.pack).title : game.i18n.localize("FUMobile.WorldItems"),
  })).sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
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

export async function chooseClassItem(actor, type) {
  const classes = classNames(actor);
  const needsClass = type === "skill" && !classes.size;
  const choices = needsClass ? [] : await getChoices(actor, type, classes);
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
    window: { title: localize(type === "class" ? "AddClass" : "AddSkill") },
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

export async function addClassItem(actor, type, uuid) {
  const item = await foundry.utils.fromUuid(uuid);
  if (!item || !isAvailable(item, actor, type, classNames(actor))) {
    ui.notifications.warn("FUMobile.Unavailable", { localize: true });
    return;
  }
  await actor.createEmbeddedDocuments("Item", [item.toObject()]);
}
