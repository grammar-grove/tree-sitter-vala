namespace Orchard {
// <- include
    public class Apple : Object {
//  ^ keyword
//         ^ keyword
        private int seeds = 5;
//              ^ type
//                          ^ number
        // Picks one.
        // <- comment
        public string pick () {
            return "one";
//          ^ keyword.return
//                  ^ string
        }
    }
}

void tidy () {
    while (true) { continue; }
//                 ^ keyword.return
    try { } finally { }
//          ^ keyword
}
