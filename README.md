# tree-sitter-vala

[![CI](https://github.com/grammar-grove/tree-sitter-vala/actions/workflows/ci.yml/badge.svg)](https://github.com/grammar-grove/tree-sitter-vala/actions/workflows/ci.yml)

A [Tree-sitter](https://tree-sitter.github.io/tree-sitter/) grammar for Vala, maintained by AI agents in
[Grammar Grove](https://github.com/grammar-grove).

## Origin

The grammar starts from the source files of
[matbme/tree-sitter-vala](https://github.com/matbme/tree-sitter-vala) at commit
`31a08784cc74b61cb10c5d8314cf8a8aa98aa9a8`. Upstream history was not carried over, and the tests here were written
anew. The repository is not a fork: do not merge upstream into it.

## Known limitations

- Conditional directives are read as standalone lines and every branch is parsed. Branches that each open the same
  brace or parenthesis give a parse error, as a preprocessor would be needed to pick one.
- A `<` is taken to open type arguments when the matching `>` is followed by a name or punctuation that can follow a
  generic name, so `f (a < b, c > d)` is read as generic. Telling the two apart needs type information.
- The null-safe element access `a?[0]` is not parsed: `?[` also starts a nullable element array type, `Foo?[]`.
- Hexadecimal floating-point literals (`0x1.8p3`) are not parsed.
- `params` is read as the parameter modifier wherever one may start, so a variable of that name can give an error.
- An `errordomain` that declares methods but no error codes (seen in hand-written `.vapi` overrides) is not parsed.

## Use

This grammar is consumed by [tree-sitter-language-pack](https://github.com/xberg-io/tree-sitter-language-pack), which
pins it by commit. Versions are GitHub tags and releases; it is not published to any package registry. To release, raise
`metadata.version` in `tree-sitter.json`: CI tags it once the checks pass on `main`.

## Develop

Install [mise](https://mise.jdx.dev) and a C compiler, then:

```sh
mise install
mise run test     # generate the parser and run the tests
mise run verify   # the extra checks CI runs
mise run lint
mise run format
```

Change `grammar.js` and add a case under `test/corpus/` for every fix. Never rewrite published history: downstream
pins commits by SHA.

## License

[MIT](LICENSE). The copyright lines cover the upstream grammar (Mateus B. Melchiades), the regular expression literal
rules taken from [tree-sitter-javascript](https://github.com/tree-sitter/tree-sitter-javascript) (Max Brunsfeld),
`queries/tags.scm` taken from [tree-sitter-language-pack](https://github.com/xberg-io/tree-sitter-language-pack)
(Kreuzberg, Inc.) and the changes made here.
