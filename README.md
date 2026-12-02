# Fabula Ultima Mobile Character Sheet

An optional player character sheet for Foundry VTT and ProjectFU. It uses ProjectFU's actor data, automation, and item sheets. The sheet uses an original visual design inspired by the card layout of a digital character sheet.

## Compatibility

| Foundry VTT | ProjectFU |
|---|---|
| 13 | 4.16.3 |
| 14 | 5.0.0 |

This module can be enabled alongside your mobile interface module. It handles the character sheet itself. Foundry dialogs, chat, and the rest of the tabletop continue to use their own interfaces.

## Manual installation

1. Find your Foundry **User Data** directory. If you use a hosting provider, open its file manager and find the equivalent directory.
2. Extract the ZIP into **Data/modules**. Check that the manifest is at **Data/modules/fabula-mobile-sheet/module.json**.
3. Restart the Foundry server. Launch the Fabula Ultima world as a GM.
4. Open **Game Settings → Manage Modules**, enable **Fabula Ultima Mobile Character Sheet**, and save.
5. Open a player character's sheet. In the sheet's title-bar controls, open **Configure Sheet**, select **Fabula Ultima Mobile**, and save. This setting applies to everyone opening that actor. The GM can also set the character-sheet default in Foundry's **Configure Default Sheets** settings.

To switch back, choose the stock sheet in **Configure Sheet**. Both sheets work with the same actor data.

## Using the sheet

- In **Overview**, tap the plus or minus next to HP, MP, IP, or FP to adjust by one. Tap a number to enter a value directly. Tap the arrow on the FP card to use ProjectFU's spend flow.
- **Attribute Check** and **Initiative** are available from the overview. Expand **More checks** for Open, Group, and Opposed checks.
- Expand **Status effects** for status toggles and affinities. **Rest, advancement & currency** holds rest, the IP-restoring variant, currency, experience, the level-up button, and editable level and pronouns.
- Swipe the tab strip sideways to reach the remaining sections. The Classes, Features, Spells, Items, Notes, Effects, and Levels sections use the system's existing mechanics and settings.
- In **Classes**, use **Add** on the Classes or Skills list. The class picker shows available classes from world items and ProjectFU's configured compendiums. The skills picker shows available skills associated with the character's current classes. Both hide entries already on the character. Use the existing skill level control to increase an owned skill.
- Pick an entry and tap **Add**, or use **Create custom** to make a blank entry. The picker adds an item to the character. Use ProjectFU's **Levels** tab to assign it to an advancement if your table uses the advancement tracker.
