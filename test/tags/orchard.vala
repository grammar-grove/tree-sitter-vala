namespace Orchard {
//        ^ definition.module
    public delegate int Weigher (int grams);
//                      ^ definition.type
    public interface Peelable : Object {
//                   ^ definition.interface
        public abstract void peel ();
//                           ^ definition.method
    }
    public class Apple : Object {
//               ^ definition.class
        private int seeds = 5;
//                  ^ definition.field
        public Apple () { }
//             ^ definition.constructor
        public void slice () { print ("cut"); }
//                  ^ definition.method
//                             ^ reference.call
    }
}

public errordomain BasketError {
//                 ^ definition.enum
    EMPTY
}
public class Box<T> {
//           ^ definition.class
}
