def lum(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    c=[x/12.92 if x<=0.03928 else ((x+0.055)/1.055)**2.4 for x in c]
    return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]
def cr(a,b):
    la,lb=sorted([lum(a),lum(b)],reverse=True); return (la+0.05)/(lb+0.05)
pairs=[('ink-1000','#17181B','paper-1','#F4F0E6'),('ink-1000','#17181B','paper-0','#FBF9F4'),
('ink-900','#3D4047','paper-1','#F4F0E6'),('ink-700','#5C5F66','paper-1','#F4F0E6'),('ink-700','#5C5F66','paper-0','#FBF9F4'),('ink-700','#5C5F66','paper-2','#ECE6D8'),
('peacock','#0B5D5B','paper-0','#FBF9F4'),('peacock','#0B5D5B','paper-1','#F4F0E6'),('white','#FFFFFF','peacock','#0B5D5B'),
('ink-1000','#17181B','marigold','#F2A900'),('leaf','#1A6E40','paper-0','#FBF9F4'),('leaf','#1A6E40','leaf-bg','#E2EFE4'),
('brick','#A8241C','paper-0','#FBF9F4'),('brick','#A8241C','brick-bg','#F7E3DF'),('ochre','#8A5300','paper-0','#FBF9F4'),('ochre','#8A5300','ochre-bg','#FAEBCC'),
('night-text','#EDEAE3','night','#121316'),('night-muted','#A7A39A','night','#121316'),('night-muted','#A7A39A','night-2','#1C1E22'),('marigold','#F2A900','night','#121316'),('leaf-night','#5CC98B','night','#121316'),('brick-night','#FF8A7A','night','#121316'),
('ink-500','#85878B','paper-1','#F4F0E6')]
for a,ha,b,hb in pairs: r=cr(ha,hb); print(f'{a:12} on {b:10} {r:5.2f} {"AA" if r>=4.5 else ("AA-large" if r>=3 else "FAIL")}')
