#include "tree_sitter/parser.h"

enum TokenType {
    VERBATIM_CONTENT,
    ERROR_SENTINEL,
};

enum { CLOSING_QUOTES = 3 };

void *tree_sitter_vala_external_scanner_create(void) { return NULL; }

void tree_sitter_vala_external_scanner_destroy(void *payload) { (void)payload; }

unsigned tree_sitter_vala_external_scanner_serialize(void *payload, char *buffer) {
    (void)payload;
    (void)buffer;
    return 0;
}

void tree_sitter_vala_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {
    (void)payload;
    (void)buffer;
    (void)length;
}

// The content of a `"""` string: everything, newlines and lone quotes included, up to the first `"""`.
bool tree_sitter_vala_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
    (void)payload;
    if (!valid_symbols[VERBATIM_CONTENT] || valid_symbols[ERROR_SENTINEL]) {
        return false;
    }

    bool has_content = false;
    while (!lexer->eof(lexer)) {
        if (lexer->lookahead != '"') {
            lexer->advance(lexer, false);
            has_content = true;
            continue;
        }

        lexer->mark_end(lexer);
        unsigned quotes = 0;
        while (quotes < CLOSING_QUOTES && lexer->lookahead == '"') {
            lexer->advance(lexer, false);
            quotes++;
        }
        if (quotes == CLOSING_QUOTES) {
            lexer->result_symbol = VERBATIM_CONTENT;
            return has_content;
        }
        has_content = true;
    }

    return false;
}
