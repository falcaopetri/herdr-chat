// SKETCH of the cards side panel: reads the cards JSONL the post_card MCP server writes ($HC_CARDS_FILE, here props.file),
// filter chips by kind and state with counts, one row per card: kind dot + title + source + Reply (a no-op in the sketch).
// Modeled on Shepherdr's Tasks panel. Static: it reads the file once and on a 2 s timer.
import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, readTextFile, run, theme } from "herdr";

const KINDS = ["decision", "fact", "result", "routine"];
const STATES = ["open", "answered", "info", "done"];

export default class Cards extends View {
  init(_p, cx) {
    this.cards = []; this.kind = null; this.state = null;
    const load = async (cx) => {
      const text = (await readTextFile(props()?.file ?? "/tmp/hc-real-cards.jsonl")) ?? "";
      this.cards = text.split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
      cx.notify();
    };
    load(cx);
    cx.timer.every(2000, (cx) => load(cx));
  }

  render() {
    const t = theme();
    const color = (k) => (k === "decision" ? t.blocked : k === "result" ? t.ansi2 : k === "fact" ? t.accent : t.dim);
    const shown = this.cards.filter((c) => (!this.kind || c.kind === this.kind) && (!this.state || c.state === this.state));
    const chip = (id, label, n, on, fn) => h_flex().id(id).h(24).px(9).gap(5).items_center().rounded(12).cursor_pointer().text_size(12)
      .border_1().border_color(on ? t.accent : t.border).bg(on ? t.raised : t.background).text_color(on ? t.foreground : t.dim)
      .on_click((_e, cx) => { fn(); cx.notify(); }).child(label).child(div().text_size(11).text_color(t.dim).child(String(n)));
    const count = (f) => this.cards.filter(f).length;
    return v_flex().id("cards-panel").w_full().h_full().p(14).gap(10).bg(t.background).text_color(t.foreground)
      .child(div().text_size(15).font_semibold().child("Cards"))
      .child(h_flex().gap(6).flex_wrap().children(KINDS.map((k) => chip(`k-${k}`, k, count((c) => c.kind === k), this.kind === k, () => { this.kind = this.kind === k ? null : k; }))))
      .child(h_flex().gap(6).flex_wrap().children(STATES.map((s) => chip(`s-${s}`, s, count((c) => c.state === s), this.state === s, () => { this.state = this.state === s ? null : s; }))))
      .child(v_flex().gap(6).children(shown.map((c) => h_flex().id(`row-${c.id}`).h(38).px(10).gap(8).items_center().rounded(8).border_1().border_color(t.border).bg(t.surface)
        .child(div().flex_none().w(8).h(8).rounded(4).bg(color(c.kind)))
        .child(div().flex_1().min_w(0).truncate().text_size(13).child(c.title))
        .child(div().flex_none().text_size(11).text_color(t.dim).child(`${c.source ?? ""} ${c.id}`))
        .child(h_flex().id(`reply-${c.id}`).flex_none().h(24).px(8).items_center().rounded(6).cursor_pointer().text_size(11.5).text_color(t.muted)
          .hover((s) => s.bg(t.hover)).on_click(() => run(`chat.card:${c.id}:${c.title}`)).child("Reply")))))
      .child(shown.length ? div() : div().text_size(12).text_color(t.dim).child("No cards."));
  }
}
