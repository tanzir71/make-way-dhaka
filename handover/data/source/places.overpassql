[out:json][timeout:170][bbox:23.685,90.330,23.885,90.465];
(
 way[railway~"^(rail|subway|light_rail|monorail)$"];
 node[railway=level_crossing];
 node[railway=station];
 nwr[natural=water]; way[waterway=riverbank];
 nwr[leisure=park]; way[leisure~"^(pitch|stadium|garden)$"][name];
 way[landuse~"^(military|industrial|railway|cemetery|grass|farmland|commercial|retail)$"];
 nwr[aeroway~"^(aerodrome|runway|terminal)$"];
 nwr[amenity~"^(hospital|fuel|bus_station|marketplace|fire_station)$"];
 node[place~"^(suburb|neighbourhood|quarter|city_block|town)$"];
 way[place~"^(suburb|neighbourhood|quarter)$"];
);
out body geom qt;
