import { FUStandardActorSheet } from "../../../systems/projectfu/module/sheets/actor-standard-sheet.mjs";

import { addItem, chooseItem } from "./class-picker.mjs";

const MODULE_ID = "fabula-mobile-sheet";
const RESOURCES = [
  { key: "hp", label: "FU.HealthPoints", abbr: "FU.HealthAbbr", icon: "fa-heart", hasMax: true },
  { key: "mp", label: "FU.MindPoints", abbr: "FU.MindAbbr", icon: "fa-droplet", hasMax: true },
  { key: "ip", label: "FU.InventoryPoints", abbr: "FU.InventoryAbbr", icon: "fa-suitcase", hasMax: true },
  { key: "fp", label: "FU.FabulaPoints", abbr: "FU.FabulaAbbr", icon: "fa-star", hasMax: false },
];
const CHECKS = [
  { type: "open-check", label: "FU.OpenCheck", icon: "fa-dice" },
  { type: "group-check", label: "FU.GroupRollCheck", icon: "fa-users" },
  { type: "opposed-check", label: "FU.OpposedCheck", icon: "fa-arrows-left-right" },
];
const ITEM_TITLES = {
  class: "AddClass",
  skill: "AddSkill",
  classFeature: "AddFeature",
  optionalFeature: "AddFeature",
  miscAbility: "AddAbility",
  project: "AddProject",
  rule: "AddRule",
};
const FEATURE_TYPES = ["classFeature", "optionalFeature", "miscAbility", "project"];

const TAB_ICONS = {
  stats: "fa-grip",
  classes: "fa-book-open",
  features: "fa-wand-sparkles",
  spells: "fa-bolt",
  items: "fa-suitcase",
  notes: "fa-feather",
  effects: "fa-shield-halved",
  advancements: "fa-arrow-trend-up",
  settings: "fa-gear",
};

function resourceOverridden(actor, key) {
  return actor.overrides?.system?.resources?.[key]?.value !== undefined;
}

class FabulaMobileSheet extends FUStandardActorSheet {
  static DEFAULT_OPTIONS = {
    classes: [MODULE_ID],
    position: { width: 740, height: 820 },
    actions: {
      createItem: FabulaMobileSheet.#createItem,
      createClassFeature: FabulaMobileSheet.#createFeature,
      mobileEditPortrait: FabulaMobileSheet.#editPortrait,
      mobileAdjustResource: FabulaMobileSheet.#adjustResource,
      mobileFullRest: FabulaMobileSheet.#fullRest,
    },
  };

  static PARTS = {
    ...FUStandardActorSheet.PARTS,
    tabs: { template: `modules/${MODULE_ID}/templates/tabs.hbs`, scrollable: [""] },
    header: { template: `modules/${MODULE_ID}/templates/header.hbs` },
  };

  #pickerOpen = false;
  #openPanels = new Set();
  #resourceUpdate = Promise.resolve();

  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if (partId === "tabs") {
      context.mobileTabs = Object.values(context.tabs).map((tab) => ({ ...tab, icon: TAB_ICONS[tab.id] }));
    }
    if (partId === "header") {
      const resources = this.actor.system.resources;
      const i18n = game.i18n;
      context.mobileCanEdit = this.isEditable;
      context.mobileResources = RESOURCES.map((resource) => {
        const { key, hasMax, label } = resource;
        const { value, max } = resources[key];
        const name = i18n.localize(label);
        return {
          ...resource,
          value,
          max,
          fill: hasMax && max > 0 ? Math.min(100, Math.max(0, value / max * 100)) : 0,
          canEdit: this.isEditable && !resourceOverridden(this.actor, key),
          isFabula: key === "fp",
          crisis: key === "hp" && resources.hp.inCrisis,
          decreaseLabel: i18n.format("FUMobile.Decrease", { resource: name }),
          increaseLabel: i18n.format("FUMobile.Increase", { resource: name }),
        };
      });
      context.mobileChecks = CHECKS;
      context.mobileActiveConditions = context.statusEffectToggles.filter(({ active }) => active).length;
      context.mobilePanels = Object.fromEntries([...this.#openPanels].map((id) => [id, true]));
    }
    return context;
  }

  _attachPartListeners(partId, element, options) {
    super._attachPartListeners(partId, element, options);
    if (partId === "header") {
      element.addEventListener("toggle", ({ target }) => {
        const panel = target.dataset.mobilePanel;
        if (!panel || !target.isConnected) return;
        if (target.open) this.#openPanels.add(panel);
        else this.#openPanels.delete(panel);
      }, { capture: true });
    }
    if (partId === "stats") {
      const body = element.querySelector(".body-section");
      const grid = body?.querySelector(".action-container");
      const actions = grid?.closest("fieldset");
      if (actions) {
        actions.classList.add("fu-mobile-overview-actions");
        body.before(actions);
        if (grid.childElementCount > 8) {
          const equipment = grid.querySelector('[data-type="equipment"]');
          if (equipment) grid.after(equipment);
        }
      }
    }
    for (const table of element.querySelectorAll(".fu-table")) {
      const labels = new Map();
      for (const cell of table.querySelectorAll(":scope > .fu-table__header > [data-column]")) {
        labels.set(cell.dataset.column, cell.textContent.trim());
      }
      for (const cell of table.querySelectorAll(":scope > .fu-table__row-container > .fu-table__row > [data-column]")) {
        const column = cell.dataset.column;
        const label = labels.get(column);
        if (label && column !== "name" && column !== "controls") cell.dataset.mobileLabel = label;
      }
    }
  }

  changeTab(tab, group, options) {
    const previous = this.tabGroups[group];
    const result = super.changeTab(tab, group, options);
    if (group === "primary" && previous !== this.tabGroups[group]) {
      const content = this.element?.querySelector(".window-content");
      if (content) content.scrollTop = 0;
      for (const button of this.element?.querySelectorAll(".fu-mobile-nav button") ?? []) {
        if (button.dataset.tab === this.tabGroups[group]) button.setAttribute("aria-current", "true");
        else button.removeAttribute("aria-current");
      }
    }
    return result;
  }

  static #createItem(event, target) {
    if (!this.isEditable) return;
    // Older ProjectFU versions define the native action directly on the standard sheet.
    const nativeHandler = FUStandardActorSheet.DEFAULT_OPTIONS.actions.createItem ?? this._onCreateItem;
    const createCustom = () => nativeHandler.call(this, event, target);
    const { type, subType: subtype } = target.dataset;
    const title = ITEM_TITLES[type];
    const inFeaturesTab = target.closest?.('[data-tab="features"]');
    if (!title || (type !== "class" && type !== "skill" && !inFeaturesTab)) return createCustom();
    return this.#openPicker({ types: [type], subtype, title }, createCustom);
  }

  static #createFeature(event, target) {
    const nativeHandler = FUStandardActorSheet.DEFAULT_OPTIONS.actions.createClassFeature;
    return this.#openPicker({ types: FEATURE_TYPES, title: "AddFeature" },
      () => nativeHandler.call(this, event, target));
  }

  async #openPicker(scope, createCustom) {
    if (!this.isEditable || this.#pickerOpen) return;
    this.#pickerOpen = true;
    try {
      const choice = await chooseItem(this.actor, scope);
      if (!this.isEditable || !choice || choice === "cancel") return;
      if (choice === "custom") return await createCustom();
      await addItem(this.actor, scope, choice);
    } catch (error) {
      console.error(MODULE_ID, error);
      ui.notifications.error("FUMobile.PickerFailed", { localize: true });
    } finally {
      this.#pickerOpen = false;
    }
  }

  static #editPortrait(event, target) {
    if (!this.isEditable) return;
    // Foundry's image action reads and updates the image element's src.
    const image = target.querySelector('img[data-edit="img"]');
    if (image) return this.options.actions.editImage.call(this, event, image);
  }

  static #adjustResource(_event, target) {
    const { resource: key, step } = target.dataset;
    const resource = RESOURCES.find((entry) => entry.key === key);
    const delta = Number(step);
    if (!resource || ![-1, 1].includes(delta)) return;
    // Wait for the previous click to commit before reading the next value.
    this.#resourceUpdate = this.#resourceUpdate.then(async () => {
      if (!this.isEditable || resourceOverridden(this.actor, key)) return;
      const { value } = this.actor.system.resources[key];
      const next = Math.max(0, value + delta);
      if (next !== value) await this.actor.update({ [`system.resources.${key}.value`]: next });
    }).catch((error) => {
      console.error(MODULE_ID, error);
      ui.notifications.error(game.i18n.format("FUMobile.UpdateFailed", {
        resource: game.i18n.localize(resource.label),
      }));
    });
    return this.#resourceUpdate;
  }

  static async #fullRest() {
    if (this.isEditable) await this.actor.rest(true);
  }
}

Hooks.once("init", () => {
  if (game.system.id !== "projectfu") return;
  foundry.documents.collections.Actors.registerSheet(MODULE_ID, FabulaMobileSheet, {
    types: ["character"],
    label: "FUMobile.Sheet",
    makeDefault: false,
  });
});
