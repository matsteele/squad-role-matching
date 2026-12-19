# demo-cart: roles a recruiter chose to work on now

State: chosen, untested. Decider: Mat Steele. Raised 18 Dec 2026.

## Context

A bookmark says "I like this kind of role". It does not say "I will work this one". The question was whether a recruiter picking roles to work now, and putting them in an order, tells us more than a good match does.

## What it is

A cart: a list of roles the recruiter has chosen to work on now, in the order they chose. "Add to cart" on a card adds a role ("In cart" once it is in); the list can move a role up or down, remove it, or take the recruiter to its card. The list sits in a column beside the recommended roles (under 1200px it opens from a "Cart (n)" button), above the bookmarks. Nothing is sent to Squad: the list says "Working on these would start in Squad."

## Storage

Two kinds in `matching.recommendation_event`, both append-only:

- `cart`: one role. Removing it is an `undo` row pointing at it. Adding a role that is already in the cart changes nothing.
- `cart_order`: the whole order as a list of role ids (`role_ids`, no role of its own). The latest row wins. Roles no longer in the cart are ignored. Roles the order does not list go last, oldest first. A role added after the order was stored (for example removed and added again) also goes last.

Not for me on a role in the cart leaves it in the cart.

## Not used for ranking

The ranker, training and the eval never read either kind. They are stored only.

## Why it may matter

Choosing a role to work is a stronger signal than a bookmark: it costs the recruiter a place in a short list. So it is the first signal to test as an input to the ranking.

## Untested

We have not shown that a cart role is a better label than a bookmark, or that the order carries information.

## What would test it

Let a few recruiters use the cart for a few weeks. Then, for roles in the cart and for bookmarks left out of it, record which ones the recruiter goes on to submit to, against roles the model scored the same. If cart roles are submitted to more often, try the cart as an input in the ranker and check it in the offline eval before claiming anything.
