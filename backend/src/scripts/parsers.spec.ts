import { findSubjectInCatalog } from './catalog.js';
import {
  FipiOracle,
  parseFipiPageHtml,
  serializeAnswerForFipi,
} from './fipi-parse.js';
import { htmlToBasicMarkdown } from './kege-parse.js';
import {
  buildAcceptedAnswers,
  sanitizeMarkdownContent,
  validateMarkdownQuality,
} from './types.js';

describe('serializeAnswerForFipi', () => {
  it('converts checkbox ЕГЭ digits into FIPI bitmask', () => {
    expect(
      serializeAnswerForFipi({ inputKind: 'checkbox', optionCount: 5 }, '234'),
    ).toBe('01110');
    expect(
      serializeAnswerForFipi(
        { inputKind: 'checkbox', optionCount: 5 },
        '1, 3, 5',
      ),
    ).toBe('10101');
    expect(
      serializeAnswerForFipi(
        { inputKind: 'checkbox', optionCount: 5 },
        '01110',
      ),
    ).toBe('01110');
    expect(
      serializeAnswerForFipi({ inputKind: 'checkbox', optionCount: 5 }, '6'),
    ).toBeNull();
  });

  it('serializes select matching, radio, and text answers', () => {
    expect(
      serializeAnswerForFipi({ inputKind: 'select', optionCount: 4 }, '2 1 3 4'),
    ).toBe('2134');
    expect(
      serializeAnswerForFipi({ inputKind: 'radio', optionCount: 4 }, '3'),
    ).toBe('3');
    expect(
      serializeAnswerForFipi({ inputKind: 'text' }, '−0,25'),
    ).toBe('-0,25');
  });
});

describe('parseFipiPageHtml', () => {
  const russian = findSubjectInCatalog('russian')!;
  const oracle = new FipiOracle();

  it('extracts checkbox options from table.distractors-table', async () => {
    const html = `
      <div class="qblock" id="q41634D">
        <form name="checkform41634D">
          <input type="Hidden" name="guid" value="abc-guid-1">
          <table>
            <tr><td class="cell_0"><p>Укажите предложения с ОДНОЙ запятой.</p></td></tr>
            <tr><td>
              <table class="submit-outblock">
                <tr><td class="varinats-block">
                  <table class="distractors-table">
                    <tr class="active-distractor"><td><input type="checkbox" name="test0"></td><td> 1) </td><td><p>Первое предложение.</p></td></tr>
                    <tr class="active-distractor"><td><input type="checkbox" name="test1"></td><td> 2) </td><td><p>Второе предложение.</p></td></tr>
                    <tr class="active-distractor"><td><input type="checkbox" name="test2"></td><td> 3) </td><td><p>Третье предложение.</p></td></tr>
                  </table>
                </td></tr>
              </table>
            </td></tr>
          </table>
          <input type="hidden" name="csrftoken" value="tok123">
        </form>
      </div>
      <div id="i41634D">
        <span class="canselect">41634D</span>
        <td class="param-row"><div>3.8.4 Знаки препинания</div></td>
      </div>
    `;

    const parsed = await parseFipiPageHtml(html, russian, 'PROJ', oracle);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].sourceId).toBe('fipi:russian:41634D');
    expect(parsed[0].fipiMeta?.inputKind).toBe('checkbox');
    expect(parsed[0].fipiMeta?.optionCount).toBe(3);
    expect(parsed[0].fipiMeta?.rawOptions).toEqual([
      '1) Первое предложение.',
      '2) Второе предложение.',
      '3) Третье предложение.',
    ]);
    expect(parsed[0].plainText).toContain('1) Первое предложение.');
    expect(parsed[0].fipiMeta?.csrfToken).toBe('tok123');
  });

  it('attaches shared reading passage to grouped tasks and parses select matching tables', async () => {
    const html = `
      <div class="qblock">
        <div class="hint">Прочитайте текст и выполните задания.</div>
        <p>(1)Осенью лес становится золотым. (2)Листья тихо падают на землю.</p>
      </div>
      <div class="qblock" id="qB7074E">
        <form name="checkformB7074E">
          <input type="hidden" name="guid" value="guid-match">
          <table>
            <tr><td class="cell_0"><p>Установите соответствие между позициями А и Б.</p></td></tr>
            <tr><td>
              <table class="submit-outblock">
                <tr><td class="varinats-block">
                  <table class="answer-table">
                    <tr><td>А</td><td>Б</td></tr>
                    <tr>
                      <td><select name="ans0"><option value="1">1</option></select></td>
                      <td><select name="ans1"><option value="2">2</option></select></td>
                    </tr>
                  </table>
                </td></tr>
              </table>
            </td></tr>
          </table>
        </form>
      </div>
      <div id="iB7074E">
        <span class="canselect">B7074E</span>
        <div class="number-in-group-text">1 (4A36FC)</div>
      </div>
    `;

    const parsed = await parseFipiPageHtml(html, russian, 'PROJ', oracle);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].fipiMeta?.inputKind).toBe('select');
    expect(parsed[0].fipiMeta?.optionCount).toBe(2);
    expect(parsed[0].fipiMeta?.selectLabels).toEqual(['А', 'Б']);
    expect(parsed[0].fipiMeta?.groupId).toBe('4A36FC');
    expect(parsed[0].fipiMeta?.hasSharedPassage).toBe(true);
    expect(parsed[0].plainText).toContain('(1)Осенью лес становится золотым.');
  });
});

describe('htmlToBasicMarkdown (KEGE)', () => {
  it('preserves code blocks, spaces around bold, chained scripts, and ordered lists', () => {
    const html = `
      <p>Найти <b>сумму </b>элементов x<sub>i</sub><sup>2</sup> и С<sub>общ</sub>.</p>
      <pre>a_{1} = x^{2}\nprint(a_{1})</pre>
      <ol><li>Первый шаг</li><li>Второй шаг</li></ol>
    `;
    const { markdown } = htmlToBasicMarkdown(html);
    expect(markdown).toContain('**сумму** элементов');
    expect(markdown).toContain('$x_{i}^{2}$');
    expect(markdown).toContain('$С_{общ}$');
    expect(markdown).toContain('```\na_{1} = x^{2}\nprint(a_{1})\n```');
    expect(markdown).toContain('1. Первый шаг');
    expect(markdown).toContain('2. Второй шаг');
  });
});

describe('buildAcceptedAnswers & markdown validation', () => {
  it('generates sorted canonical + permutations for unordered checkbox digits', () => {
    const answers = buildAcceptedAnswers('4, 2, 3', { unorderedDigits: true });
    expect(answers[0]).toBe('234');
    expect(answers).toHaveLength(6);
    expect(answers).toContain('432');
  });

  it('strips hallucinated markdown images and validates quality', () => {
    const cleaned = sanitizeMarkdownContent(
      'Условие задачи.\n\n![График](https://storage.yandexcloud.net/fake.png)\n\nОтвет найдите.',
    );
    expect(cleaned).toBe('Условие задачи.\n\nОтвет найдите.');
    expect(validateMarkdownQuality(cleaned)).toEqual([]);
    expect(validateMarkdownQuality('Формула $x + 1 без закрытия')).toHaveLength(1);
  });
});
