import type {
  MaterialCapabilities,
  MaterialEditorBehaviors,
  MaterialNestingRules,
} from "@low-code/core";

/** 共享的物料能力声明；它们描述允许的编辑操作，不存储单个节点的运行时状态。 */
export const STANDARD_MATERIAL_CAPABILITIES = {
  movable: true,
  resizable: true,
  layerable: true,
  styleConfigurable: true,
} as const satisfies MaterialCapabilities;

export const STANDARD_EDITOR_BEHAVIORS = {
  deletable: true,
  duplicable: true,
  hideable: false,
  resizeHandles: [
    "north-west",
    "north",
    "north-east",
    "east",
    "south-east",
    "south",
    "south-west",
    "west",
  ],
} as const satisfies MaterialEditorBehaviors;

export const LEAF_NESTING_RULES = {
  canHaveChildren: false,
  allowAtRoot: true,
  allowedParentComponents: ["Container", "Card"],
} as const satisfies MaterialNestingRules;

export const CONTAINER_NESTING_RULES = {
  canHaveChildren: true,
  allowAtRoot: true,
  allowedParentComponents: ["Container", "Card"],
  allowedChildComponents: [
    "Button", "Container", "Image", "Text", "Input", "TextArea", "NumberInput", "Select", "Checkbox", "Switch", "DatePicker", "Card", "Divider", "Tag", "Alert", "Progress", "Statistic", "Table", "BarChart", "LineChart", "PieChart"
  ],
  maxChildren: 1_000,
} as const satisfies MaterialNestingRules;
