// A card of the conversation (hcards.js): routine = one dim line, click opens; fact = quiet; decision = highlighted; result = green edge.
import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { alpha, icon } from "./util.js";
import { markdown } from "./rich.js";
import { quoteOf } from "./hcards.js";

const LOOK = {
  routine: { ic: "check", label: "routine" },
  fact: { ic: "info", label: "fact" },
  decision: { ic: "alert", label: "needs you" },
  result: { ic: "check", label: "result" },
};

export function hcard(key, card, c) {
  const t = c.t;
  const look = LOOK[card.kind];
  const color = card.kind === "decision" ? t.blocked : card.kind === "result" ? t.ansi2 : card.kind === "fact" ? t.accent : t.dim;
  const open = card.kind !== "routine" || c.expanded.has(key);
  const reply = h_flex().id(`hcr-${key}`).flex_none().h(22).px(8).gap(4).items_center().rounded(6).cursor_pointer().text_size(11.5).text_color(t.muted)
    .hover((s) => s.bg(t.hover)).on_click((_e, cx) => { cx.stop_propagation(); c.quoteCard(quoteOf(card), cx); })
    .child(icon("corner-up-right", 11)).child("Reply");
  const head = h_flex().id(`hch-${key}`).h(card.kind === "routine" ? 24 : 28).px(10).gap(7).items_center().text_size(card.kind === "routine" ? 12 : 12.5)
    .when(card.kind === "routine", (e) => e.cursor_pointer().on_click((_e, cx) => c.toggle(key, cx)))
    .child(icon(card.kind === "routine" && !open ? "chevron-right" : look.ic, 12).text_color(color))
    .child(div().flex_none().text_size(11).text_color(color).font_medium().child(look.label))
    .child(div().flex_1().min_w(0).truncate().font_medium().text_color(card.kind === "routine" ? t.dim : t.foreground).child(card.title))
    .when(card.from, (e) => e.child(div().flex_none().text_size(11).text_color(t.dim).child(card.from)))
    .child(div().flex_none().text_size(11).text_color(t.dim).child(card.id))
    .when(card.kind !== "routine" || open, (e) => e.child(reply));
  const strong = card.kind === "decision";
  // A thin colored bar on the left and a light tint for every kind; needs-you is stronger (tint + outline), never a full fill.
  return h_flex().id(`hc-${key}`).w_full().rounded(10).overflow_hidden()
    .border_1().border_color(strong ? alpha(color, 0.55) : t.border)
    .bg(alpha(color, strong ? 0.08 : card.kind === "routine" ? 0.03 : 0.07))
    .child(div().flex_none().h_full().w(strong ? 5 : 3).bg(color))
    .child(v_flex().flex_1().min_w(0)
    .child(head)
    .when(open && card.body, (e) => e.child(div().px(12).pb(8).pl(29).text_size(13.5).line_height("20px")
      .text_color(card.kind === "routine" ? t.dim : t.foreground).child(markdown(`hcb-${key}`, card.body, c)))));
}
