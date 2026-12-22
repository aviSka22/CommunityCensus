/**
 * What the design system and the language files ask of every screen and component (S04,
 * `.claude/rules/ui-i18n.md`). Each rule is a shape of code that must not be written.
 */
const DRAWN = [
  'app/**/*.tsx',
  'src/screens/**/*.tsx',
  'src/design-system/**/*.tsx',
  'src/dev/**/*.tsx',
];
const TESTS = ['**/*.test.{ts,tsx}'];

/** The only files that may touch the parts of React Native that everything else goes through. */
const BASE_PIECES = [
  'src/design-system/base/AppText.tsx',
  'src/design-system/base/AppPressable.tsx',
  'src/design-system/components/entry/TextField.tsx',
];
/** Diagnostic lines of the test builds: technical text, the same in both languages. */
const TECHNICAL = ['src/dev/self-check/toolchain/**'];

const LETTER = String.raw`/\p{L}/u`;
const SPOKEN = 'JSXAttribute[name.name=/^(accessibilityLabel|accessibilityHint|placeholder|alt)$/]';
const SIZE_NAME =
  '/^(font(Size|Weight)|lineHeight|border(\\w*Radius|\\w*Width)|(padding|margin)\\w*|gap|rowGap|columnGap)$/';

const TEXT = 'Text comes from the language files: give AppText a key.';
const VALUE = 'Colours, sizes and gaps come from tokens.ts, by name.';
const CUT = 'Text wraps. It is never cut and never made smaller to fit.';
const FORM = 'No capitals, italics or letter-spacing: each of them harms Kannada.';
const PIECES =
  'Text is drawn by AppText, pressed things are made with AppPressable, typed text with the fields.';
const NAMED = 'A screen reader needs an accessibilityLabel here.';

const say = (message, ...selectors) => selectors.map((selector) => ({ selector, message }));

const text = say(
  TEXT,
  `JSXText[value=${LETTER}]`,
  `JSXElement > JSXExpressionContainer > Literal[value=${LETTER}]`,
  `JSXElement > JSXExpressionContainer > TemplateLiteral > TemplateElement[value.raw=${LETTER}]`,
  `Property[key.name="text"] > Literal[value=${LETTER}]`,
  `Property[key.name="text"] > TemplateLiteral > TemplateElement[value.raw=${LETTER}]`,
  `${SPOKEN} > Literal[value=${LETTER}]`,
  `${SPOKEN} > JSXExpressionContainer > Literal[value=${LETTER}]`,
  `${SPOKEN} > JSXExpressionContainer > TemplateLiteral > TemplateElement[value.raw=${LETTER}]`,
);

const others = [
  ...say(
    VALUE,
    'Literal[value=/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i]',
    'Literal[value=/^(rgb|hsl|hwb)a?\\(/i]',
    'Property[key.name=/[cC]olor$/] > Literal',
    `Property[key.name=${SIZE_NAME}] > Literal[value!=0]`,
    `Property[key.name=${SIZE_NAME}] > UnaryExpression > Literal`,
  ),
  ...say(CUT, 'JSXAttribute[name.name=/^(numberOfLines|ellipsizeMode|adjustsFontSizeToFit)$/]'),
  ...say(
    FORM,
    'Property[key.name=/^(textTransform|fontStyle|letterSpacing)$/]',
    'CallExpression[callee.property.name=/^to(Locale)?UpperCase$/]',
  ),
  // `eslint-plugin-react-native-a11y` does not run on this ESLint, and it could not see our own
  // pieces. AppPressable asks for a name by its type; these are the parts that do not.
  ...say(
    NAMED,
    'JSXOpeningElement[name.name="Image"]:not(:has(JSXAttribute[name.name="accessibilityLabel"]))',
    'JSXOpeningElement:has(JSXAttribute[name.name="accessibilityRole"] Literal[value="image"]):not(:has(JSXAttribute[name.name="accessibilityLabel"]))',
    'JSXOpeningElement[name.name=/^(TextInput|Pressable)$/]:not(:has(JSXAttribute[name.name="accessibilityLabel"]))',
  ),
];

const pieces = say(
  PIECES,
  'ImportDeclaration[source.value="react-native"] > ImportSpecifier[importKind!="type"][imported.name=/^(Text|TextInput|Pressable|Button|Touchable\\w*)$/]',
);

const rule = (...groups) => ({ 'no-restricted-syntax': ['error', ...groups.flat()] });

export default [
  {
    name: 'communitycensus/design-system',
    files: DRAWN,
    ignores: [...TESTS, ...BASE_PIECES, ...TECHNICAL],
    rules: rule(text, others, pieces),
  },
  {
    name: 'communitycensus/design-system-base-pieces',
    files: BASE_PIECES,
    rules: rule(text, others),
  },
  {
    name: 'communitycensus/design-system-technical',
    files: TECHNICAL.map((folder) => `${folder}/*.tsx`),
    ignores: TESTS,
    rules: rule(others, pieces),
  },
];
