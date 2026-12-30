"""Original stand-in icons for vanilla materials and for Slimefun items without a picture in our packs. Nothing here is copied from the game."""
import colorsys, re, zlib
import numpy as np
from PIL import Image, ImageDraw
from icon_renderer import Renderer, BLOCKGUI, S

COLOR = [(k, tuple(int(v[i:i + 2], 16) for i in (0, 2, 4))) for k, v in (x.split("=") for x in """
water.bucket=2f6fd8 lava.bucket=f0701c nether.star=f3f1dc repeater|comparator|daylight=b9b5ad clay|gravel=9aa0a8 soul.sand|soul.soil=54402f spawner|trial=3b4d5c dried.kelp=3a4a26 string=e6e6e6 grass.block|mycelium=6aa84f
light.blue=5fb4e6 light.gray=a3a39c white=e8ebea orange=ee7f25 magenta=c155b8 yellow=f6cb36 lime=7cc62a pink=ee92b2 gray=50565a cyan=1f9399 purple=8436b4 blue=3f4aa6 brown=7b5030 green=5d7f22 red=ac302b black=25262b
netherite|ancient.debris=54484b crying.obsidian=4a1f8c obsidian=2b2140 redstone=c4231a|x lapis=2f58b8 emerald=2fc268 diamond=5fdfd6 amethyst=9a6bd6 copper=cf7350 gold|glowstone|blaze|honey|bee\b=f2bf3c iron|steel|chain|anvil|cauldron|bucket=c9cdcf coal|charcoal|wither|ink=2f3034 quartz|calcite|bone|skeleton|sugar|paper|snow|egg=ece6dc
prismarine|warden|sculk|echo|heart.of=2d8f8a warped=2f9a8b crimson|nether.wart=9b2a3c nether|magma|lava|fire=8e2b26 end.stone|sand|birch=dccf98 purpur|chorus|shulker=a678a6 ice|water|glass|phantom|diamond=8fc4ee moss|leaves|vine|cactus|kelp|slime|creeper|grass|sapling|fern|lily|seagrass|bamboo|turtle|zombie=5fa23c
dark.oak=4a2f17 pale.oak=d9d0cb oak|chest|barrel|crafting|book|loom|lectern|stick|ladder|bow=b08a52 spruce=7a5733 jungle=b07e56 acacia=b85f33 cherry=e3a7b0 mangrove=7c3833 leather|dirt|podzol|mud|rabbit|cocoa|cookie|bread|wheat|hay=94643c
apple|beetroot|berries|poppy|tnt|bed=c9352e carrot|pumpkin|melon.reina|terracotta|brick=c9662e potato|dandelion|sunflower|sponge=e0c04a melon=7fae35 beef|pork|mutton|chicken|salmon|flesh|meat|ham|cod|fish=d3705a milk=f3f3f3 ender|void|dragon=1f6e63 deepslate|blackstone|basalt=48484e stone|cobble|andesite|gravel|tuff|furnace|dispenser|dropper|observer|piston|hopper=858585 granite=9c6b58 diorite=c9c9ca
sulfur=dcd34a cinnabar=b8412f resin=e0702a mushroom|fungus=b98a6a flint=3c3b3d feather|wool|string|cobweb|cloth=e6e6e6
fire|infern|demon|blood|ruby=d23c2c aqua|ocean|water=2f7fd1 poison|toxic|uranium|nuclear|radi=8fd42f soul|spirit=58c8cf magic|arcane|mystic|enchant|rune|crysta|prism=b15fe0 titan|alumin|silver|tin|zinc|osmium|magne=b9c3cc cobalt=2f63c9 bronze|brass=c98b3c lead=5b6480 dark|shadow=3a3350 sun|solar=ffc94a luck=57c75b berserk=c03a34 efficient=3f8fd8 clon=c679d8 supreme=e0a82e""".replace("|x", "").split())]

def color(name):
    n = name.lower()
    for k, c in COLOR:
        if re.search(rf"\b(?:{k})", n):
            return c
    h = zlib.crc32(re.sub(r"\W*\b([ivx]+|\d+)\b", "", n).encode()) % 360
    return tuple(int(255 * v) for v in colorsys.hls_to_rgb(h / 360, .52, .5))

mix = lambda c, t, k: tuple(int(a + (b - a) * k) for a, b in zip(c, t))
dark, light = (lambda c, k: mix(c, (12, 10, 24), k)), (lambda c, k: mix(c, (255, 250, 230), k))

def tile(name, c, kind):
    """A 16x16 block side: speckle plus one detail that tells the block family apart."""
    r = np.random.default_rng(zlib.crc32(name.encode()))
    a = np.clip(np.array(c, float) * (1 + (r.random((16, 16, 1)) - .5) * (.08 if kind == "flat" else .24)), 0, 255)
    if kind == "planks":
        a[3::4] *= .68
        for i in range(4): a[i * 4:i * 4 + 3, (5 + i * 6) % 16] *= .72
    elif kind == "log": a[:, ::3] *= .72
    elif kind == "bricks":
        a[3::4] *= .62
        for i in range(4): a[i * 4:i * 4 + 3, (i % 2) * 4 + 3::8] *= .62
    elif kind == "metal":
        a[0], a[:, 0], a[15], a[:, 15] = a[0] * 1.25, a[:, 0] * 1.25, a[15] * .66, a[:, 15] * .66
        a[4:12, 4:12] *= 1.1
    elif kind == "ore":
        a = np.clip(np.array((128, 128, 128) if "Deepslate" not in name else (74, 74, 80), float) * (1 + (r.random((16, 16, 1)) - .5) * .2), 0, 255)
        for x, y in ((3, 3), (10, 2), (6, 7), (12, 9), (3, 11), (9, 13)):
            a[y:y + 2, x:x + 3] = c; a[y, x + 1] = light(c, .55)
    elif kind == "chest":
        a[0], a[15], a[:, 0], a[:, 15], a[5] = [np.array(dark(c, .55))] * 5
        a[4:8, 7:9] = (214, 214, 208)
    elif kind == "machine":
        a[0], a[15], a[:, 0], a[:, 15] = [np.array(dark(c, .45))] * 4
        a[3:10, 3:13] = dark(c, .72); a[5:8, 5:7] = a[5:8, 9:11] = light(c, .6); a[12, 4:12:2] = light(c, .4)
    elif kind == "face":
        a[6:9, 2:6] = a[6:9, 10:14] = (244, 244, 240); a[6:9, 4:6] = a[6:9, 10:12] = dark(c, .8); a[11:13, 5:11] = dark(c, .5)
    elif kind == "glass":
        a = np.dstack([a, np.full((16, 16), 70.)]); a[[0, 15], :] = a[:, [0, 15]] = (*light(c, .35), 235)
        for i in range(4): a[6 - i, 3 + i] = (255, 255, 255, 210)
    if a.shape[2] == 3: a = np.dstack([a, np.full((16, 16), 255.)])
    return np.clip(a, 0, 255).astype("uint8")

class Cube(Renderer):
    def __init__(self): self.tc = {}
    def draw(self, side, top, height=16, inset=0):
        self.tc = {"s": side, "t": top}
        face = lambda t: {"texture": t}
        return self.d3({}, [{"from": [inset, 0, inset], "to": [16 - inset, height, 16 - inset], "faces": {k: face("t" if k in ("up", "down") else "s") for k in ("up", "down", "north", "south", "east", "west")}}], {"gui": BLOCKGUI})
cube = Cube()

# Item shapes: polygons on a 16x16 grid, each with a shade from -1 (dark) to 1 (light). The outline is added afterwards.
P = {
 "ingot": [([(1, 9), (9, 4), (14, 7), (14, 11), (6, 14), (1, 12)], -.3), ([(1, 9), (9, 4), (14, 7), (6, 11)], .35)],
 "nugget": [([(4, 9), (8, 6), (12, 8), (11, 11), (6, 12)], -.1), ([(5, 9), (8, 7), (10, 8), (7, 10)], .5)],
 "gem": [([(8, 1), (13, 6), (8, 14), (3, 6)], 0), ([(8, 1), (3, 6), (8, 6)], .55), ([(8, 6), (13, 6), (8, 14)], -.35)],
 "dust": [([(1, 13), (5, 7), (8, 5), (11, 8), (14, 13)], -.05), ([(4, 10), (7, 6), (9, 8), (7, 11)], .45), ([(11, 10), (13, 13), (9, 13)], -.4)],
 "ball": [([(5, 2), (10, 2), (13, 5), (13, 10), (10, 13), (5, 13), (2, 10), (2, 5)], 0), ([(5, 3), (8, 3), (4, 8), (3, 6)], .6), ([(12, 7), (12, 10), (9, 12), (6, 12)], -.4)],
 "rod": [([(11, 1), (14, 4), (4, 14), (1, 11)], 0), ([(11, 1), (12, 2), (2, 12), (1, 11)], .45)],
 "bucket": [([(2, 4), (13, 4), (11, 14), (4, 14)], "#c9cdcf"), ([(2, 3), (13, 3), (12, 6), (3, 6)], .25), ([(9, 7), (12, 7), (10, 13), (8, 13)], "#8e959b")],
 "bottle": [([(6, 1), (9, 1), (9, 5), (13, 9), (12, 14), (3, 14), (2, 9), (6, 5)], "#cfe6ee"), ([(3, 9), (12, 9), (12, 13), (3, 13)], 0), ([(4, 10), (6, 10), (6, 12), (4, 12)], .6)],
 "sword": [([(13, 1), (14, 2), (6, 11), (4, 9)], .2), ([(3, 7), (8, 12), (7, 13), (2, 8)], -.45), ([(4, 11), (1, 14)], "#6b4a2b")],
 "pickaxe": [([(11, 5), (2, 14)], "#8a6238"), ([(4, 2), (9, 1), (14, 6), (13, 11), (12, 7), (8, 3)], .1)],
 "axe": [([(11, 4), (2, 14)], "#8a6238"), ([(6, 3), (10, 1), (13, 4), (11, 7), (9, 9), (5, 7)], .1)],
 "shovel": [([(10, 5), (2, 14)], "#8a6238"), ([(10, 2), (14, 1), (13, 6), (9, 7), (8, 6)], .1)],
 "hoe": [([(12, 3), (2, 14)], "#8a6238"), ([(5, 2), (13, 2), (13, 5), (11, 5), (10, 4), (5, 4)], .1)],
 "bow": [([(3, 2), (7, 2), (13, 8), (13, 12), (11, 9), (6, 4)], 0), ([(3, 2), (13, 12)], "#e8e8e8")],
 "helmet": [([(2, 5), (5, 2), (10, 2), (13, 5), (13, 12), (10, 12), (10, 8), (5, 8), (5, 12), (2, 12)], 0), ([(4, 4), (6, 3), (9, 3), (9, 4)], .55)],
 "chestplate": [([(1, 3), (5, 2), (7, 4), (10, 2), (14, 3), (14, 8), (12, 7), (12, 14), (3, 14), (3, 7), (1, 8)], 0), ([(4, 5), (7, 6), (7, 12), (4, 11)], .35)],
 "leggings": [([(3, 1), (12, 1), (13, 14), (9, 14), (8, 6), (7, 6), (6, 14), (2, 14)], 0), ([(4, 2), (6, 2), (4, 12), (3, 12)], .35)],
 "boots": [([(2, 4), (6, 4), (6, 13), (1, 13), (1, 10)], 0), ([(9, 4), (13, 4), (14, 10), (14, 13), (9, 13)], -.15), ([(3, 5), (5, 5), (4, 9)], .4)],
 "fruit": [([(4, 5), (7, 4), (11, 4), (13, 7), (12, 12), (9, 14), (6, 14), (3, 11), (2, 8)], 0), ([(4, 6), (7, 5), (4, 9)], .55), ([(8, 4), (9, 1), (11, 2)], "#5c8f32")],
 "meat": [([(3, 4), (8, 2), (13, 6), (12, 11), (7, 13), (3, 10)], 0), ([(4, 5), (8, 3), (10, 5), (5, 8)], .35), ([(9, 11), (13, 14)], "#efe6d6")],
 "bowl": [([(1, 7), (14, 7), (11, 13), (4, 13)], "#a8774a"), ([(2, 7), (5, 4), (10, 4), (13, 7)], 0), ([(5, 6), (7, 5), (9, 6)], .5)],
 "plant": [([(8, 14), (7, 5)], "#6f8f3a"), ([(7, 9), (2, 7), (2, 3), (6, 5)], 0), ([(8, 8), (13, 6), (13, 1), (9, 4)], .25)],
 "flower": [([(8, 15), (8, 8)], "#55803a"), ([(8, 1), (10, 4), (13, 5), (11, 8), (8, 10), (5, 8), (3, 5), (6, 4)], .05), ([(7, 5), (9, 5), (9, 7), (7, 7)], "#f4d35e")],
 "seeds": [([(3, 4), (5, 3), (6, 6), (4, 7)], .2), ([(9, 3), (12, 4), (11, 7), (8, 6)], -.1), ([(5, 10), (8, 9), (8, 12), (6, 13)], 0), ([(11, 10), (13, 9), (13, 12), (11, 13)], .25)],
 "book": [([(2, 3), (11, 1), (14, 3), (14, 12), (5, 14), (2, 12)], -.1), ([(5, 5), (13, 3), (13, 5), (5, 7)], .5), ([(3, 12), (12, 10), (13, 11), (5, 13)], "#efe6cf")],
 "sheet": [([(3, 2), (12, 1), (13, 13), (4, 14)], .3), ([(5, 5), (11, 4)], -.4), ([(5, 8), (11, 7)], -.4), ([(5, 11), (9, 10)], -.4)],
 "feather": [([(13, 1), (14, 5), (8, 11), (4, 11), (5, 6)], .2), ([(13, 2), (2, 14)], -.35)],
 "shard": [([(9, 1), (12, 5), (10, 14), (6, 14), (4, 8)], 0), ([(9, 1), (8, 13), (6, 13), (5, 8)], .45)],
 "rune": [([(4, 1), (11, 1), (14, 5), (13, 12), (9, 14), (4, 13), (1, 8)], -.35), ([(8, 3), (11, 8), (8, 12), (4, 8)], .5), ([(8, 6), (9, 8), (8, 10), (6, 8)], -.2)],
 "part": [([(6, 1), (9, 1), (10, 3), (12, 3), (14, 6), (12, 8), (14, 10), (12, 13), (9, 12), (8, 14), (5, 13), (4, 11), (1, 10), (2, 7), (1, 5), (4, 3)], 0), ([(6, 5), (9, 5), (10, 8), (8, 10), (5, 9)], -.55), ([(4, 4), (7, 2), (8, 3), (4, 6)], .5)],
 "bee": [([(3, 7), (6, 4), (12, 5), (14, 9), (11, 12), (5, 12)], "#f2bf3c"), ([(7, 4), (8, 12)], "#33261c"), ([(10, 5), (11, 12)], "#33261c"), ([(5, 4), (8, 1), (11, 2), (9, 5)], "#dff2ff")],
}
def item(shape, c):
    im = Image.new("RGBA", (16, 16)); d = ImageDraw.Draw(im)
    for pts, k in P[shape]:
        f = tuple(int(k[i:i + 2], 16) for i in (1, 3, 5)) if isinstance(k, str) else light(c, k) if k > 0 else dark(c, -k)
        d.line(pts, fill=f + (255,), width=2) if len(pts) == 2 else d.polygon(pts, fill=f + (255,))
    a = np.asarray(im).copy(); m = a[..., 3] > 0; e = np.zeros_like(m)
    e[1:] |= m[:-1]; e[:-1] |= m[1:]; e[:, 1:] |= m[:, :-1]; e[:, :-1] |= m[:, 1:]
    a[e & ~m] = dark(c, .72) + (255,)
    return Image.fromarray(a).resize((S, S), Image.NEAREST)

SHAPES = [(k, v) for k, v in (x.split("=") for x in r"""
spawn.egg|mob.egg|\begg\b=ball glazed|concrete|terracotta$|ghost.block|block$|\blog$|wood$|planks$|stem$|hyphae$|ore$=block
music.disc|\bdisc|\bcoin|ring$=ball trait|book|knowledge|script|compendium|tome|guide=book soul.jar|potion|juice|bottle|honey.bottle|breath|\bvial|milk|tea$|coffee|wine|beer|smoothie|oil$|cream$|sauce=bottle molten|bucket=bucket
axe.head|(?<!pick)axe$|axe\b.*\d$=axe pick.head|pickaxe|pick$|drill=pickaxe shovel|spade=shovel hoe$|hoe\b|scythe|kama=hoe sword|blade|katana|dagger|trident|shears=sword crossbow|bow$|fishing.rod=bow
helmet|goggles|\bhat|crown|mask|turtle.shell=helmet chestplate|gambeson|elytra|tunic|jetpack|saddle=chestplate leggings|pants=leggings boots|shoes=boots
accelerator|mutant|robotic|\bpet$|head$|skull|\bbee\b|doll|android|villager.charm|reina$=head seeds?$|beans$|grain=seeds tulip|daisy|orchid|allium|poppy|dandelion|bluet|cornflower|lilac|rose|sunflower|blossom|flower(?!.pot)|lily.of=flower
sapling|plant|bush|grass$|fern|roots?$|vines?$|kelp|seagrass|leaf|herb|fungus|mushroom(?!.*(soup|block))|sprout|bamboo$|sugar.cane|cobweb|wheat$|tree=plant
soup|stew|chowder|salad|curry|pasta|rice|ramen|bowl|noodle|porridge|risotto|cereal|yogurt|pudding|ice.cream|popped|dip$|mashed|quinoa=bowl beef|pork|mutton|chicken|rabbit$|salmon|cod$|fish|steak|meat|flesh|ham$|bacon|sausage|jerky|shrimp|kebab|roll$|membrane|leather|hide$|foot$=meat
apple|carrot|potato|beetroot|berr|melon.slice|bread|cookie|cake|pie|burger|toast|sandwich|pizza|taco|fruit|tomato|onion|pepper|garlic|cheese|butter|food|donut|muffin|waffle|pancake|candy|chocolate|orange$|lemon|lime$|banana|grape|cherry$|avocado|corn$|lettuce|cabbage|bun$|cooked|baked|roasted|fried|\begg|pumpkin.pie=fruit
ingot|\bbar$|brick$|alloy$|scrap$|singularity$=ingot nugget=nugget diamond$|emerald$|crystals?$|\bgem|star$|ruby|sapphire|topaz|prism|pearl.*crystal=gem shard|cluster$|flint|fragment|scute|spike|tooth|fang|horn=shard dust|powder|sugar$|redstone$|gunpowder|bone.meal|dye$|salt|flour|ash$|spice|essence|\blump|glowstone.dust=dust
pearl|eye$|\bball|slime.?ball|magma.cream|coal$|charcoal|charge$|quartz$|lapis|snowball|heart.of|orb|tear$|honeycomb$|ink.sac|nautilus|\bcore|shell$|wart$|sponge.bit=ball stick|\brod|wand|staff|\bbone$|torch|arrow|candle|string|lead$|chain$|lightning|wire|cable|rail=rod
paper|\bmap|card|plan|blueprint|note$|name.tag|sign|carpet|ticket|contract|module|chip|scroll|page=sheet feather|wing=feather rune|talisman|charm|amulet|totem|sigil|emblem|token|medal=rune plates?$|gear|coil|motor|component|circuit|part|upgrade|spring|lens|magnet|clock|compass|spyglass=part
capacitor|generator|machine|reactor|grinder|furnace|smeltery|factory|node|controller|terminal|panel|crafter|extractor|collector|regulator|charger|miner|quarry|infuser|table|workbench|station|chamber|transmitter|pump|refinery|press|assembler|cell|control|monitor|cache|importer|exporter|interface|bridge|teleporter|sensor|detector|dispenser|dropper|observer|piston|crafter|jukebox|beacon|spawner|vault$|command=machine
chest|barrel|backpack|crate|caja.fuerte|storage|box|hopper|bin\b|b.veda=chest""".split())]

def kind(n):
    if re.search(r"glass|\bice\b|froglight", n): return "glass"
    if re.search(r"\bore$|budding", n): return "ore"
    if re.search(r"planks|crafting|bookshelf|loom|lectern|mosaic|beehive|bee nest|composter", n): return "planks"
    if re.search(r"\blog$|wood$|stem$|hyphae$|bamboo block|pillar|basalt|hay|bone block", n): return "log"
    if re.search(r"brick|tiles|cobble|chiseled|cut ", n): return "bricks"
    if re.search(r"chest|shulker box|barrel", n): return "chest"
    if re.search(r"concrete$|terracotta|wool", n): return "flat"
    if re.search(r"(iron|gold|diamond|emerald|netherite|lapis|redstone|copper|amethyst|coal|quartz|raw \w+) block|^(block of|(waxed |exposed |weathered |oxidized )*copper)|anvil|cauldron", n): return "metal"
    return "speckle"

def stand_in(name, vanilla=False):
    """Icon for a readable item name."""
    n = re.sub(r"^(ghost block: |infested |suspicious )|\s*\(miniblock\)$", "", name.lower()).strip()
    forced = n != name.lower()
    c = color(re.sub(r"spawn egg|mob egg|_", " ", n))
    shape = next((v for k, v in SHAPES if re.search(k, n)), "block" if vanilla or forced else "rune")
    if vanilla or forced:
        if n == "redstone": shape = "dust"
        elif re.search(r"block|\bore$|planks|\blog$|wood$|hyphae|stem$|bricks|glass|stone$|deepslate|obsidian|concrete|terracotta|wool|slab|wall$|fence|trapdoor|leaves|sand|dirt|coral|chest|\bbox$|table|barrel|lamp|lantern|pumpkin$|melon$|cactus|sponge|bookshelf|copper$|purpur|nylium|nether bricks|froglight|furnace$|\bice$|bars$|cauldron|anvil|tnt|campfire", n) and "slice" not in n:
            shape = "block"
        elif n in ("bowl", "string"): shape = {"bowl": "bowl", "string": "rod"}[n]
    if shape == "head": return cube.draw(tile(n, c, "face"), tile(n, c, "flat"))
    if shape == "machine": return cube.draw(tile(n, c, "machine"), tile(n, c, "metal"))
    if shape == "chest": return cube.draw(tile(n, c, "chest"), tile(n, c, "flat"), 14)
    if shape == "block":
        k = kind(n); side = tile(n, c, k)
        return cube.draw(side, tile(n, light(c, .3), "planks") if k == "log" else tile(n, c, "flat") if k == "chest" else side, 8 if re.search("slab|campfire|trapdoor|pressure|bed$", n) else 16)
    return item(shape, c)

def structure(pattern, key):
    """An isometric view of a wall of blocks given as three rows, top row first."""
    K = 2; dx, dy, up = 28.28, 14.14, 34.64
    im = Image.new("RGBA", (S * 5, S * 6))
    for col in range(3):
        for row in (2, 1, 0):
            n = key.get(pattern[row][col], "").lower()
            if not n: continue
            c, k = color(n), kind(n)
            if n == "fire": side = tile(n, (240, 130, 30), "ore"); side[..., :3] = np.maximum(side[..., :3] // 3, 0) + np.array((150, 60, 10), "uint8"); b = cube.draw(side, side, 12, 1)
            elif "fence" in n or "bars" in n: t = tile(n, c, k); b = cube.draw(t, t, 16, 5)
            elif "slab" in n: t = tile(n, c, "flat"); b = cube.draw(t, t, 8)
            elif "trapdoor" in n: t = tile(n, c, "planks"); b = cube.draw(t, t, 3)
            elif re.search("dispenser|furnace|piston|stonecutter", n): b = cube.draw(tile(n, c, "machine"), tile(n, c, "metal"))
            else: b = stand_in(n, True)
            im.alpha_composite(b, (round(60 + col * dx), round(90 + col * dy - (0 - row) * up)))
    return im.crop(im.getbbox()).resize([v * K for v in im.crop(im.getbbox()).size], Image.LANCZOS)
