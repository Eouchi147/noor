/* ================= the living ink: retired in the Atlas look =================
   It used to lay three drawn layers over the first screen of a room: a paper
   grain, smoke wisps and a vignette, generated on canvases at load. On the
   night they were a texture. On the light ground they were a grey green haze
   that the Home page does not have, and Atlas draws nothing of its own over a
   ground (the pictures are the painted ones). Batch D2 hid the layers with an
   !important rule in assets/atlas-rooms.css; they are not made at all now, so
   a room pays for no canvas and no animation, and no stylesheet has to answer
   a script. The tag stays on the rooms that carried it (nothing breaks if a
   page still asks for the file), and a hero keeps whatever its own page paints. */
